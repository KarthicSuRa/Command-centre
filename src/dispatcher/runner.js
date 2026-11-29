// Runs one approved task: isolated workspace, official CLI, hard time budget,
// checks afterwards, result committed to a local branch. Never pushes or merges.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
// cross-spawn starts Windows .cmd shims (claude, agy, opencode via npm) and quotes args safely.
import { spawn } from 'cross-spawn';
import { P, expandHome } from '../lib/paths.js';
import { config } from '../lib/config.js';
import { getProject } from '../lib/projects.js';
import { setStatus } from '../lib/tasks.js';
import { emit } from '../lib/events.js';
import { claudeGuard } from '../lib/spend.js';
import { resolveBin } from '../lib/bins.js';

const SECRET_ENV = ['CC_APPROVAL_SECRET', 'CC_APPROVAL_KEY_FILE', 'TELEGRAM_BOT_TOKEN', 'CC_WEB_TOKEN'];

export function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function isGitRepo(dir) {
  try { return dir && fs.existsSync(dir) && git(dir, ['rev-parse', '--is-inside-work-tree']) === 'true'; } catch { return false; }
}

export function prepareWorkspace(task, project) {
  const runDir = path.join(P.runs, task.id);
  fs.mkdirSync(runDir, { recursive: true });
  if (isGitRepo(project.repo)) {
    const wt = path.join(P.worktrees, task.id);
    const branch = `cc/${task.id}`;
    if (!fs.existsSync(wt)) {
      fs.mkdirSync(P.worktrees, { recursive: true });
      let exists = false;
      try { git(project.repo, ['rev-parse', '--verify', branch]); exists = true; } catch { /* new */ }
      git(project.repo, exists ? ['worktree', 'add', wt, branch] : ['worktree', 'add', '-b', branch, wt, 'HEAD']);
    }
    return { cwd: wt, branch, runDir, git: true };
  }
  // No repo configured: a scratch folder, so the worker still has a sandbox.
  const scratch = path.join(runDir, 'work');
  fs.mkdirSync(scratch, { recursive: true });
  return { cwd: scratch, branch: null, runDir, git: false };
}

export function buildPrompt(task, project) {
  return [
    `You are working on task ${task.id} for project "${project.name}".`,
    '',
    `# ${task.title}`,
    '',
    task.body || '',
    '',
    '## Acceptance criteria (you will be judged on these)',
    ...task.acceptance.map((a) => `- ${a}`),
    '',
    '## Rules',
    '- Work only inside the current directory. It is a throwaway git worktree on its own branch.',
    '- Do NOT push, merge, deploy, run migrations, publish packages, or touch production config.',
    '- If the task needs any of those, or you are blocked, stop and end with one line:',
    '  NEEDS_INPUT: <your question>',
    `- Stay within about ${task.budget.turns} steps. Small, focused changes.`,
    '- Finish with a short summary: what you changed, and how each acceptance criterion is met.',
    project.notes ? `\n## Project notes\n${project.notes}` : '',
  ].join('\n');
}

function fill(arg, vars) {
  return String(arg).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

export function workerEnv(worker) {
  const env = { ...process.env };
  for (const k of SECRET_ENV) delete env[k];
  if (worker.home) {
    const home = expandHome(worker.home);
    fs.mkdirSync(home, { recursive: true });
    env.HOME = home;
    // Windows CLIs read USERPROFILE / APPDATA rather than HOME.
    if (process.platform === 'win32') {
      env.USERPROFILE = home;
      env.APPDATA = path.join(home, 'AppData', 'Roaming');
      env.LOCALAPPDATA = path.join(home, 'AppData', 'Local');
    }
  }
  env.CC_TASK = '1';
  return env;
}

export function runProcess(cmd, args, { cwd, env, logFile, minutes }) {
  return new Promise((resolve) => {
    const log = fs.createWriteStream(logFile, { flags: 'a' });
    let out = '';
    let child;
    try {
      child = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      log.end(`\n[cc] could not start: ${e.message}\n`);
      resolve({ code: -1, error: e.message, out });
      return;
    }
    const onData = (d) => { log.write(d); out = (out + d.toString()).slice(-20000); };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 10000).unref();
    }, minutes * 60000);
    child.on('error', (e) => { clearTimeout(timer); log.end(`\n[cc] ${e.message}\n`); resolve({ code: -1, error: e.message, out }); });
    child.on('close', (code) => { clearTimeout(timer); log.end(); resolve({ code, timedOut, out }); });
  });
}

// Both official CLIs can end with one JSON result object:
//   claude --output-format json -> { type: 'result', result, total_cost_usd, usage }
//   agy    --output-format json -> { status, response, usage: { total_tokens, ... }, error? }
// Docs: code.claude.com/docs/en/headless, antigravity.google/docs/cli/headless
const isResult = (j) => j && typeof j === 'object' && (j.type === 'result' || 'total_cost_usd' in j || ('status' in j && ('response' in j || 'usage' in j || 'error' in j)));
export function parseAgentJson(out) {
  const trimmed = out.trim();
  try { const j = JSON.parse(trimmed); if (isResult(j)) return j; } catch { /* not one clean object */ }
  const start = trimmed.lastIndexOf('\n{');
  if (start >= 0) { try { const j = JSON.parse(trimmed.slice(start + 1)); if (isResult(j)) return j; } catch { /* keep looking */ } }
  for (const l of trimmed.split('\n').reverse()) {
    const t = l.trim();
    if (!t.startsWith('{')) continue;
    try { const j = JSON.parse(t); if (isResult(j)) return j; } catch { /* keep looking */ }
  }
  return null;
}
export const parseClaudeJson = parseAgentJson;

function usageOf(out, extra) {
  const j = parseAgentJson(out);
  if (!j || !j.usage) return null;
  const u = j.usage;
  const input = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_tokens || 0);
  const output = (u.output_tokens || 0) + (u.thinking_tokens || 0);
  return {
    cost_usd: j.total_cost_usd !== undefined ? Number(j.total_cost_usd) : null, // agy reports tokens, not cost
    input_tokens: input,
    output_tokens: output,
    total_tokens: u.total_tokens || input + output,
    ...extra,
  };
}

export const textOf = (out) => { const j = parseAgentJson(out); return j?.result ?? j?.response ?? out; };
export const tail = (s, n = 4000) => (s.length > n ? `…${s.slice(-n)}` : s);
export const shell = (c) => (process.platform === 'win32' ? ['cmd.exe', ['/d', '/s', '/c', c]] : ['sh', ['-c', c]]);

export function header(logFile, text) {
  fs.appendFileSync(logFile, `\n[cc] ── ${text} ── ${new Date().toISOString()}\n`);
}

// Run a helper model (reviewer, triage) and report usage.
export async function helper(name, prompt, { task, cwd, logFile, minutes }) {
  const w = config().workers[name];
  if (!w?.command?.length) return { skipped: `no worker "${name}" configured` };
  if (w.pool === 'claude') { const g = claudeGuard(); if (g.paused) return { skipped: g.reason }; }
  const vars = { prompt, turns: 8, model: w.model || '', task_id: task.id, worktree: cwd };
  const [cmd, ...args] = w.command.map((a) => fill(a, vars));
  const res = await runProcess(resolveBin(cmd), args, { cwd, env: workerEnv(w), logFile, minutes });
  const usage = usageOf(res.out, { task: task.id, pool: w.pool, worker: name, role: name });
  if (usage) emit('run_usage', usage);
  if (res.error || res.timedOut || res.code !== 0) return { skipped: res.error || (res.timedOut ? 'timed out' : `exit ${res.code}`) };
  const text = textOf(res.out);
  fs.appendFileSync(logFile, `\n[cc] ${name} says:\n${String(text).trim()}\n`); // readable in the live console
  return { text };
}

export function reviewPrompt(task, diff, checks) {
  return [
    `You are reviewing task ${task.id}: "${task.title}". Do not edit anything.`,
    '', '## Acceptance criteria', ...task.acceptance.map((a) => `- ${a}`),
    '', '## Checks', checks.length ? checks.map((c) => `- ${c.cmd}: ${c.ok ? 'passed' : 'failed'}`).join('\n') : '- none configured',
    '', '## Diff', '```diff', tail(diff || '(no changes)', 30000), '```',
    '', 'For each criterion say met / not met in one line. Then end with exactly one line:',
    'VERDICT: PASS   (all criteria met)',
    'or',
    'VERDICT: FIX <the specific changes still needed, one paragraph>',
  ].join('\n');
}

export async function runTask(task) {
  const cfg = config();
  const loop = { review: true, reviewer: 'claude-reviewer', triage: 'claude-triage', max_fix_attempts: 1,
    review_types: ['implement', 'test', 'boilerplate'], ...(cfg.loop || {}) };
  const project = getProject(task.project);
  const worker = cfg.workers[task.worker];
  if (!project || !worker) { setStatus(task.id, 'failed', { note: 'project or worker missing from config' }); return; }

  // Human tasks: nothing to launch, it's your turn.
  if (!worker.command || worker.command.length === 0) {
    setStatus(task.id, 'needs_input', { note: 'Human task: do it, drop results in inbox/ or kb/, then accept.' });
    return;
  }

  let ws;
  try { ws = prepareWorkspace(task, project); } catch (e) { setStatus(task.id, 'failed', { note: `workspace: ${e.message}` }); return; }

  const logFile = path.join(ws.runDir, 'log.txt');
  const started = new Date().toISOString();
  const base = ws.git ? git(ws.cwd, ['rev-parse', 'HEAD']) : null;
  const run = { started, worker: task.worker, cwd: ws.cwd, branch: ws.branch, log: path.relative(P.root, logFile), attempts: 0 };
  setStatus(task.id, 'running', { run });
  emit('run_started', { task: task.id, pool: task.pool, worker: task.worker });

  const stage = (name, extra = {}) => emit('stage', { task: task.id, pool: task.pool, worker: task.worker, stage: name, ...extra });
  const finish = (status, note) => {
    run.finished = new Date().toISOString();
    emit('run_finished', { task: task.id, pool: task.pool, status, attempts: run.attempts, minutes: Math.round((Date.parse(run.finished) - Date.parse(started)) / 600) / 100 });
    return setStatus(task.id, status, { run, note });
  };
  const triage = async (why) => {
    if (!loop.triage) return why;
    stage('triaging');
    header(logFile, 'triage (Haiku)');
    const logTail = tail(fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '', 6000);
    const r = await helper(loop.triage, `A coding agent's run failed (${why}). In at most two sentences: the most likely cause, and the fix. Be concrete.\n\nLog tail:\n${logTail}`, { task, cwd: ws.cwd, logFile, minutes: 3 });
    return r.text ? `${why}. Why: ${r.text.trim().slice(0, 400)}` : why;
  };

  let feedback = '';
  const maxAttempts = 1 + Math.max(0, loop.max_fix_attempts);
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    run.attempts = attempt;
    const last = attempt === maxAttempts;
    stage(attempt === 1 ? 'working' : 'fixing', { attempt });
    header(logFile, attempt === 1 ? `attempt 1 (${task.worker})` : `fix attempt ${attempt} (${task.worker})`);
    const prompt = buildPrompt(task, project) + (feedback ? `\n\n## Fix needed (attempt ${attempt})\nYour previous attempt is already committed in this folder. Fix only this:\n${feedback}` : '');
    fs.writeFileSync(path.join(ws.runDir, `prompt-${attempt}.md`), prompt);
    const vars = { prompt, turns: task.budget.turns, model: task.model || worker.model || '', task_id: task.id, worktree: ws.cwd };
    const [cmd, ...args] = worker.command.map((a) => fill(a, vars));
    const res = await runProcess(resolveBin(cmd), args, { cwd: ws.cwd, env: workerEnv(worker), logFile, minutes: task.budget.minutes });
    run.exit = res.code;
    const usage = usageOf(res.out, { task: task.id, pool: task.pool, worker: task.worker, role: 'worker', attempt });
    if (usage) emit('run_usage', usage);
    // agy exits 0 even when its JSON status says otherwise; trust the status.
    const result = parseAgentJson(res.out);
    if (result?.status && result.status !== 'SUCCESS' && res.code === 0) {
      res.code = 1;
      fs.appendFileSync(logFile, `\n[cc] agent status ${result.status}${result.error ? `: ${JSON.stringify(result.error).slice(0, 300)}` : ''}\n`);
    }

    if (res.error) return finish('failed', `could not start ${cmd}: ${res.error}`);
    if (res.timedOut) return finish('failed', await triage(`stopped after the ${task.budget.minutes} min budget`));

    if (ws.git) {
      try {
        git(ws.cwd, ['add', '-A']);
        if (git(ws.cwd, ['diff', '--cached', '--stat'])) {
          git(ws.cwd, ['-c', 'user.name=cc-dispatcher', '-c', 'user.email=cc@localhost', 'commit', '-q', '-m', `cc ${task.id}: ${task.title}${attempt > 1 ? ` (fix ${attempt - 1})` : ''}`]);
        }
        const stat = git(ws.cwd, ['diff', '--stat', `${base}..HEAD`]);
        run.diffstat = stat ? stat.split('\n').pop().trim() : 'no changes';
      } catch (e) { run.diffstat = `commit failed: ${e.message.split('\n')[0]}`; }
    }

    const ask = /NEEDS_INPUT:\s*([^\n"\\]+)/.exec(textOf(res.out));
    if (ask) return finish('needs_input', ask[1].trim().slice(0, 500));

    if (res.code !== 0) {
      if (!last) { feedback = `The run exited with code ${res.code}. Last output:\n${tail(res.out, 3000)}`; continue; }
      return finish('failed', await triage(`exit code ${res.code}`));
    }

    // Free checks first: tests, lint, type checks from the project card.
    stage('checking', { attempt });
    const checks = [];
    for (const c of project.checks || []) {
      header(logFile, `check: ${c}`);
      const [sh, shArgs] = shell(c);
      const r = await runProcess(sh, shArgs, { cwd: ws.cwd, env: workerEnv({}), logFile, minutes: 15 });
      checks.push({ cmd: c, ok: r.code === 0, out: tail(r.out, 2000) });
    }
    run.checks = checks.map(({ cmd: c, ok }) => ({ cmd: c, ok }));
    const failedChecks = checks.filter((c) => !c.ok);
    if (failedChecks.length) {
      if (!last) { feedback = `These checks failed:\n${failedChecks.map((c) => `$ ${c.cmd}\n${c.out}`).join('\n\n')}`; continue; }
      return finish('failed', await triage(`checks failed: ${failedChecks.map((c) => c.cmd).join(', ')}`));
    }

    // Review: a cheaper model checks the diff against the acceptance criteria.
    if (!loop.review || !ws.git || !loop.review_types.includes(task.type)) return finish('review', run.diffstat || 'done');
    stage('reviewing', { attempt });
    header(logFile, `review (${loop.reviewer})`);
    const diff = git(ws.cwd, ['diff', `${base}..HEAD`]);
    const rv = await helper(loop.reviewer, reviewPrompt(task, diff, checks), { task, cwd: ws.cwd, logFile, minutes: 10 });
    if (rv.skipped) return finish('review', `${run.diffstat}. Automatic review skipped (${rv.skipped}).`);
    const m = /VERDICT:\s*(PASS|FIX)\s*:?\s*([\s\S]*)$/i.exec(rv.text.trim());
    const verdict = m ? m[1].toUpperCase() : 'UNCLEAR';
    const notes = (m?.[2] || rv.text).trim().slice(0, 1500);
    run.review = { verdict, notes: notes.slice(0, 600), attempt };
    emit('review_verdict', { task: task.id, pool: task.pool, verdict, attempt });
    if (verdict === 'PASS') return finish('review', `${run.diffstat}. Reviewer: all criteria met${attempt > 1 ? ` after ${attempt - 1} automatic fix` : ''}.`);
    if (verdict === 'FIX' && !last) { feedback = notes; continue; }
    return finish('review', `${run.diffstat}. Reviewer still has concerns: ${notes.slice(0, 300)}`);
  }
  return finish('failed', 'loop ended unexpectedly');
}
