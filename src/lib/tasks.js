import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { P } from './paths.js';
import { parse, stringify } from './fm.js';
import { config } from './config.js';
import { getProject } from './projects.js';
import { checkApproval, writeApproval, revokeApproval } from './approval.js';
import { emit } from './events.js';

// Stored statuses. "approved" is never stored: it is computed from a valid,
// signed approval that matches the task's current content.
export const STORED = ['proposed', 'running', 'review', 'needs_input', 'done', 'failed', 'dropped'];
export const TYPES = ['plan', 'implement', 'read', 'boilerplate', 'test', 'review', 'research', 'media'];

// Fields the system changes while a task moves; editing these does not void approval.
const VOLATILE = new Set(['status', 'run', 'updated', 'note']);

const fileOf = (id) => path.join(P.tasks, `${id}.md`);

export class TaskError extends Error {}

export function contentHash(data, body) {
  const stable = Object.fromEntries(Object.entries(data)
    .filter(([k]) => !VOLATILE.has(k)).sort(([a], [b]) => a.localeCompare(b)));
  return crypto.createHash('sha256').update(JSON.stringify(stable) + '\n' + body.trim()).digest('hex').slice(0, 16);
}

function nextId() {
  fs.mkdirSync(P.tasks, { recursive: true });
  const counter = path.join(P.tasks, '.counter');
  let n = 0;
  try { n = parseInt(fs.readFileSync(counter, 'utf8'), 10) || 0; } catch { /* first */ }
  n += 1;
  fs.writeFileSync(counter, String(n));
  return `T${n}`;
}

export function readTask(id) {
  if (!/^T\d+$/.test(id)) return null;
  const f = fileOf(id);
  if (!fs.existsSync(f)) return null;
  const { data, body } = parse(fs.readFileSync(f, 'utf8'));
  const hash = contentHash(data, body);
  const gate = data.status === 'proposed' ? checkApproval(id, hash) : { approved: false };
  return {
    ...data,
    body: body.trim(),
    hash,
    approved: gate.approved,
    approval_verified: gate.verified === true,
    approval_note: data.status === 'proposed' && !gate.approved && gate.rec ? gate.reason : undefined,
    effective_status: gate.approved ? 'approved' : data.status,
  };
}

function writeTask(id, data, body) {
  fs.mkdirSync(P.tasks, { recursive: true });
  fs.writeFileSync(fileOf(id), stringify(data, `\n${body.trim()}\n`));
}

export function listTasks(filter = {}) {
  if (!fs.existsSync(P.tasks)) return [];
  return fs.readdirSync(P.tasks)
    .filter((f) => /^T\d+\.md$/.test(f))
    .map((f) => readTask(f.replace(/\.md$/, '')))
    .filter(Boolean)
    .filter((t) => !filter.status || t.effective_status === filter.status)
    .filter((t) => !filter.project || t.project === filter.project)
    .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
}

function destructiveHits(text) {
  const pats = config().dispatcher?.destructive_patterns || [];
  const low = text.toLowerCase();
  return pats.filter((p) => low.includes(p.toLowerCase()));
}

function resolveAndValidate(input, existing) {
  const cfg = config();
  const t = { ...existing, ...input };
  const project = getProject(t.project || '');
  if (!project) throw new TaskError(`Unknown project "${t.project}". Use list_projects.`);
  if (!t.title || t.title.length < 5) throw new TaskError('Every task needs a clear title.');
  if (!TYPES.includes(t.type)) throw new TaskError(`type must be one of ${TYPES.join(', ')}`);
  if (!Array.isArray(t.acceptance) || t.acceptance.filter(Boolean).length === 0) {
    throw new TaskError('Every task needs acceptance criteria: how will we know it is done?');
  }
  const dc = project.data_class || 'own';
  let worker = t.worker || cfg.routing?.[t.type] || project.default_worker;
  let routedNote;
  // Antigravity work goes to the project's own Google account (A: agy, B/C: their IDE window).
  const acct = cfg.google_accounts?.[String(project.google_account || '').toUpperCase()];
  const isAntigravity = (n) => cfg.workers[n]?.kind === 'ide' || String(cfg.workers[n]?.command?.[0] || '') === 'agy';
  if (acct && cfg.workers[acct] && isAntigravity(worker) && worker !== acct) {
    if (t.worker) routedNote = `moved to ${acct}: ${project.name} uses Google account ${String(project.google_account).toUpperCase()}`;
    worker = acct;
  }
  const allowed = (name) => (cfg.workers[name]?.data_classes || []).includes(dc);
  // Default not allowed here (e.g. free models on client code)? Fall back instead of refusing.
  if (!t.worker && cfg.workers[worker] && !allowed(worker) && cfg.routing_fallback?.[t.type] && allowed(cfg.routing_fallback[t.type])) {
    routedNote = `routed to ${cfg.routing_fallback[t.type]}: ${worker} isn't allowed on ${dc} data`;
    worker = cfg.routing_fallback[t.type];
  }
  const w = cfg.workers[worker];
  if (!w) throw new TaskError(`Unknown worker "${worker}".`);
  if (!allowed(worker)) {
    throw new TaskError(`Worker "${worker}" is not allowed on ${dc} data (project ${project.slug}). Pick another worker.`);
  }
  const max = cfg.budgets?.max || { turns: 80, minutes: 120 };
  const budget = { ...(cfg.budgets?.default || { turns: 30, minutes: 45 }), ...(t.budget || {}) };
  budget.turns = Math.min(budget.turns, max.turns);
  budget.minutes = Math.min(budget.minutes, max.minutes);
  for (const dep of t.depends_on || []) {
    if (!readTask(dep)) throw new TaskError(`depends_on refers to unknown task ${dep}.`);
  }
  const hits = destructiveHits(`${t.title}\n${t.body || ''}\n${(t.acceptance || []).join('\n')}`);
  return {
    data: {
      id: t.id,
      project: project.slug,
      title: t.title,
      type: t.type,
      worker,
      pool: w.pool,
      ...(t.model ? { model: t.model } : {}),
      data_class: dc,
      priority: t.priority ?? project.priority ?? 2,
      risk: hits.length ? 'high' : (t.risk || 'low'),
      needs_second_yes: hits.length > 0,
      ...(hits.length ? { destructive: hits } : {}),
      budget,
      depends_on: t.depends_on || [],
      acceptance: t.acceptance.filter(Boolean),
      proposed_by: t.proposed_by || 'planner',
      ...(routedNote ? { routing: routedNote } : {}),
      created: t.created || new Date().toISOString(),
      status: 'proposed',
    },
    body: t.body || '',
  };
}

// Planner-facing: creates tasks in "proposed". There is deliberately no way to approve here.
export function proposeTask(input) {
  const id = nextId();
  const { data, body } = resolveAndValidate({ ...input, id }, {});
  writeTask(id, data, body);
  emit('task_proposed', { task: id, project: data.project, title: data.title, worker: data.worker });
  return readTask(id);
}

export function reviseTask(id, changes) {
  const cur = readTask(id);
  if (!cur) throw new TaskError(`No task ${id}.`);
  if (!['proposed', 'needs_input', 'failed'].includes(cur.status)) {
    throw new TaskError(`${id} is ${cur.status}; only proposed, needs_input or failed tasks can be revised.`);
  }
  const { body: oldBody, hash, approved, approval_verified, approval_note, effective_status, ...old } = cur;
  const { data, body } = resolveAndValidate({ ...changes, body: changes.body ?? oldBody, id }, old);
  writeTask(id, data, body);
  revokeApproval(id);
  emit('task_revised', { task: id, was_approved: approved });
  return readTask(id);
}

// Human-facing only (bot, web, cli). `second` confirms destructive tasks.
export function approveTask(id, by, { second = false } = {}) {
  const t = readTask(id);
  if (!t) throw new TaskError(`No task ${id}.`);
  if (t.status !== 'proposed') throw new TaskError(`${id} is ${t.status}, not waiting for approval.`);
  if (t.needs_second_yes && !second) {
    const err = new TaskError(`${id} touches: ${t.destructive.join(', ')}. Confirm with "yes ${id.slice(1)}".`);
    err.needsSecond = true;
    throw err;
  }
  writeApproval(id, t.hash, by);
  emit('task_approved', { task: id, by });
  return readTask(id);
}

export function setStatus(id, status, extra = {}) {
  if (!STORED.includes(status)) throw new TaskError(`Bad status ${status}`);
  const f = fileOf(id);
  const { data, body } = parse(fs.readFileSync(f, 'utf8'));
  data.status = status;
  data.updated = new Date().toISOString();
  Object.assign(data, extra);
  writeTask(id, data, body);
  if (status !== 'proposed') revokeApproval(id);
  emit(`task_${status}`, { task: id, ...(extra.note ? { note: extra.note } : {}) });
  return readTask(id);
}

export function dropTask(id, by) {
  const t = readTask(id);
  if (!t) throw new TaskError(`No task ${id}.`);
  if (t.status === 'running') throw new TaskError(`${id} is running; pause first or wait.`);
  return setStatus(id, 'dropped', { note: `dropped by ${by}` });
}

export function acceptTask(id, by) {
  const t = readTask(id);
  if (!t) throw new TaskError(`No task ${id}.`);
  if (!['review', 'needs_input'].includes(t.status)) throw new TaskError(`${id} is ${t.status}, nothing to accept.`);
  return setStatus(id, 'done', { note: `accepted by ${by}` });
}

export function retryTask(id) {
  const t = readTask(id);
  if (!t) throw new TaskError(`No task ${id}.`);
  if (!['failed', 'review', 'needs_input'].includes(t.status)) throw new TaskError(`${id} is ${t.status}; nothing to retry.`);
  // Back to proposed: a retry needs a fresh approval like any other run.
  return setStatus(id, 'proposed', { note: 'retry requested' });
}

export function depsDone(t) {
  return (t.depends_on || []).every((d) => readTask(d)?.status === 'done');
}
