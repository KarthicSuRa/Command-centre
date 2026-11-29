// Safe, validated edits to config/*.yaml and projects/*.md for the Settings page.
// YAML documents are edited in place, so your comments in the files survive.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { P } from './paths.js';
import { config } from './config.js';
import { parse, stringify } from './fm.js';
import { getProject, listProjects } from './projects.js';
import { claudeGuard } from './spend.js';

export class ConfigError extends Error {}
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const CLASSES = ['client', 'own', 'public'];

function editYaml(file, fn) {
  const f = path.join(P.config, file);
  const doc = YAML.parseDocument(fs.readFileSync(f, 'utf8'));
  fn(doc);
  fs.writeFileSync(f, String(doc));
}

const int = (v, min, max, name) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new ConfigError(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
};

export function readConfigForUi() {
  const cfg = config();
  const env = process.env;
  let statusline = false;
  try {
    const s = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude', 'settings.json'), 'utf8'));
    statusline = String(s.statusLine?.command || '').includes('claude-statusline.js');
  } catch { /* not installed */ }
  return {
    timezone: cfg.timezone,
    owner: cfg.web?.owner || '',
    pools: Object.entries(cfg.pools).map(([id, p]) => ({ id, ...p })),
    workers: Object.entries(cfg.workers).map(([name, w]) => ({ name, pool: w.pool, model: w.model || null, data_classes: w.data_classes, home: w.home || null, binary: w.command?.[0] || null, kind: w.kind || 'cli', account: w.account || null })),
    google_accounts: cfg.google_accounts || {},
    projects: listProjects().map(({ notes, ...p }) => p),
    routing: cfg.routing, routing_fallback: cfg.routing_fallback || {},
    loop: cfg.loop || {}, planner: cfg.planner || {}, budgets: cfg.budgets || {},
    phone: { telegram: !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_OWNER_ID), web_token: !!env.CC_WEB_TOKEN },
    claude_statusline: statusline,
    claude_guard: claudeGuard(),
    root: P.root,
    platform: process.platform,
  };
}

export function updatePool(id, body) {
  if (!config().pools[id]) throw new ConfigError(`Unknown subscription "${id}".`);
  editYaml('pools.yaml', (doc) => {
    if (body.label !== undefined) {
      const label = String(body.label).trim();
      if (!label || label.length > 60) throw new ConfigError('Name must be 1 to 60 characters.');
      doc.setIn(['pools', id, 'label'], label);
    }
    if (body.weekly_reset !== undefined) {
      if (body.weekly_reset === null) doc.deleteIn(['pools', id, 'weekly_reset']);
      else {
        const { day, time } = body.weekly_reset;
        if (!DAYS.includes(day)) throw new ConfigError('Reset day must be mon to sun.');
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new ConfigError('Reset time must look like 09:00.');
        doc.setIn(['pools', id, 'weekly_reset'], doc.createNode({ day, time }, { flow: true }));
      }
    }
    if (body.expires !== undefined) {
      if (!body.expires) doc.deleteIn(['pools', id, 'expires']);
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(body.expires) || Number.isNaN(Date.parse(body.expires))) throw new ConfigError('End date must be a date like 2027-12-31.');
      else doc.setIn(['pools', id, 'expires'], body.expires);
    }
    if (body.max_parallel !== undefined) doc.setIn(['pools', id, 'max_parallel'], int(body.max_parallel, 1, 4, 'Parallel runs'));
    if (body.min_gap_seconds !== undefined) doc.setIn(['pools', id, 'min_gap_seconds'], int(body.min_gap_seconds, 0, 3600, 'Gap between runs'));
  });
  return config().pools[id];
}

export function updateWorkerModel(name, model) {
  const w = config().workers[name];
  if (!w) throw new ConfigError(`Unknown worker "${name}".`);
  if (!/^[\w.\-/:]{3,100}$/.test(String(model || ''))) throw new ConfigError('Pick a model from the list.');
  editYaml('workers.yaml', (doc) => doc.setIn(['workers', name, 'model'], String(model)));
  return config().workers[name];
}

const PROJECT_FIELDS = ['name', 'status', 'priority', 'data_class', 'repo', 'works_in', 'google_account', 'default_worker', 'checks', 'next_milestone'];

function validateProject(data) {
  const cfg = config();
  if (!data.name || String(data.name).length > 80) throw new ConfigError('Project name must be 1 to 80 characters.');
  if (!CLASSES.includes(data.data_class)) throw new ConfigError('Data must be client, own or public.');
  if (!['active', 'paused', 'archived'].includes(data.status)) throw new ConfigError('Status must be active, paused or archived.');
  data.priority = int(data.priority, 1, 3, 'Priority');
  if (data.google_account && !['A', 'B', 'C'].includes(data.google_account)) throw new ConfigError('Google account must be A, B or C.');
  const w = cfg.workers[data.default_worker];
  if (!w) throw new ConfigError(`Unknown worker "${data.default_worker}".`);
  if (!(w.data_classes || []).includes(data.data_class)) throw new ConfigError(`${data.default_worker} isn't allowed on ${data.data_class} projects.`);
  if (!Array.isArray(data.checks) || data.checks.some((c) => typeof c !== 'string' || c.length > 200)) throw new ConfigError('Checks must be a list of commands.');
  data.checks = data.checks.map((c) => c.trim()).filter(Boolean);
  if (data.repo) {
    if (!path.isAbsolute(data.repo.replace(/^~[/\\]/, `${os.homedir()}/`))) throw new ConfigError('Repo path must be a full path, like C:\\code\\pulse or /home/you/code/pulse.');
  }
  return data;
}

export function updateProject(slug, body) {
  const cur = getProject(slug);
  if (!cur) throw new ConfigError(`No project "${slug}".`);
  const f = path.join(P.projects, `${slug}.md`);
  const { data, body: notes } = parse(fs.readFileSync(f, 'utf8'));
  for (const k of PROJECT_FIELDS) if (body[k] !== undefined) data[k] = body[k];
  validateProject(data);
  fs.writeFileSync(f, stringify(data, `\n${notes.trim()}\n`));
  return getProject(slug);
}

export function createProject(body) {
  const slug = String(body.slug || body.name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  if (!slug) throw new ConfigError('Give the project a name.');
  if (getProject(slug)) throw new ConfigError(`A project "${slug}" already exists.`);
  const data = validateProject({
    name: body.name, status: 'active', priority: body.priority ?? 2, data_class: body.data_class || 'own',
    repo: body.repo || '', works_in: body.works_in || 'Antigravity IDE', google_account: body.google_account || '',
    default_worker: body.default_worker || 'antigravity-a', checks: body.checks || [], next_milestone: '',
  });
  fs.writeFileSync(path.join(P.projects, `${slug}.md`), stringify(data, `\n${body.summary || ''}\n\n## Notes for the planner\n- \n`));
  return getProject(slug);
}

export function updateSettings(body) {
  editYaml('settings.yaml', (doc) => {
    if (body.owner !== undefined) doc.setIn(['web', 'owner'], String(body.owner).slice(0, 40));
    if (body.planner_mode !== undefined) {
      if (!['interactive', 'headless'].includes(body.planner_mode)) throw new ConfigError('Planner mode must be interactive or headless.');
      doc.setIn(['planner', 'mode'], body.planner_mode);
    }
    if (body.review !== undefined) doc.setIn(['loop', 'review'], !!body.review);
    if (body.max_fix_attempts !== undefined) doc.setIn(['loop', 'max_fix_attempts'], int(body.max_fix_attempts, 0, 2, 'Automatic fixes'));
    if (body.triage !== undefined) doc.setIn(['loop', 'triage'], body.triage ? 'claude-triage' : false);
    if (body.claude_reserve_pct !== undefined) doc.set('claude_reserve_pct', int(body.claude_reserve_pct, 0, 90, 'Share kept for you'));
  });
  return readConfigForUi();
}
