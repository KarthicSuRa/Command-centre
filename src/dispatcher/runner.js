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

const SECRET_ENV = ['CC_APPROVAL_SECRET', 'CC_APPROVAL_KEY_FILE', 'TELEGRAM_BOT_TOKEN', 'CC_WEB_TOKEN'];

function git(cwd, args) {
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

function workerEnv(worker) {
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

function runProcess(cmd, args, { cwd, env, logFile, minutes }) {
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

export async function runTask(task) {
  const cfg = config();
  const project = getProject(task.project);
  const worker = cfg.workers[task.worker];
  if (!project || !worker) {
    setStatus(task.id, 'failed', { note: 'project or worker missing from config' });
    return;
  }

  // Human tasks: nothing to launch, it's your turn.
  if (!worker.command || worker.command.length === 0) {
    setStatus(task.id, 'needs_input', { note: 'Human task: do it, drop results in inbox/ or kb/, then accept.' });
    return;
  }

  let ws;
  try {
    ws = prepareWorkspace(task, project);
  } catch (e) {
    setStatus(task.id, 'failed', { note: `workspace: ${e.message}` });
    return;
  }

  const prompt = buildPrompt(task, project);
  fs.writeFileSync(path.join(ws.runDir, 'prompt.md'), prompt);
  const vars = { prompt, turns: task.budget.turns, model: task.model || worker.model || '', task_id: task.id, worktree: ws.cwd };
  const [cmd, ...rest] = worker.command.map((a) => fill(a, vars));
  const logFile = path.join(ws.runDir, 'log.txt');
  const started = new Date().toISOString();

  setStatus(task.id, 'running', { run: { started, worker: task.worker, cwd: ws.cwd, branch: ws.branch, log: path.relative(P.root, logFile) } });
  emit('run_started', { task: task.id, pool: task.pool, worker: task.worker });

  const res = await runProcess(cmd, rest, { cwd: ws.cwd, env: workerEnv(worker), logFile, minutes: task.budget.minutes });
  const run = { started, finished: new Date().toISOString(), worker: task.worker, cwd: ws.cwd, branch: ws.branch, log: path.relative(P.root, logFile), exit: res.code };
  emit('run_finished', { task: task.id, pool: task.pool, exit: res.code, timed_out: !!res.timedOut });

  const ask = /NEEDS_INPUT:\s*(.+)/.exec(res.out);
  if (res.error) return setStatus(task.id, 'failed', { run, note: `could not start ${cmd}: ${res.error}` });
  if (res.timedOut) return setStatus(task.id, 'failed', { run, note: `stopped after ${task.budget.minutes} min budget` });

  // Keep the worker's changes on the task branch for review.
  if (ws.git) {
    try {
      git(ws.cwd, ['add', '-A']);
      const staged = git(ws.cwd, ['diff', '--cached', '--stat']);
      if (staged) {
        git(ws.cwd, ['-c', 'user.name=cc-dispatcher', '-c', 'user.email=cc@localhost', 'commit', '-q', '-m', `cc ${task.id}: ${task.title}`]);
        run.diffstat = staged.split('\n').pop().trim();
      } else {
        run.diffstat = 'no changes';
      }
    } catch (e) { run.diffstat = `commit failed: ${e.message.split('\n')[0]}`; }
  }

  if (ask) return setStatus(task.id, 'needs_input', { run, note: ask[1].trim().slice(0, 500) });
  if (res.code !== 0) return setStatus(task.id, 'failed', { run, note: `exit code ${res.code}` });

  // Free checks first: tests, lint, type checks from the project card.
  const checks = [];
  for (const c of project.checks || []) {
    const r = await runProcess(process.platform === 'win32' ? 'cmd.exe' : 'sh', process.platform === 'win32' ? ['/d', '/s', '/c', c] : ['-c', c], { cwd: ws.cwd, env: workerEnv({}), logFile, minutes: 15 });
    checks.push({ cmd: c, ok: r.code === 0 });
  }
  run.checks = checks;
  const failed = checks.filter((c) => !c.ok);
  if (failed.length) return setStatus(task.id, 'failed', { run, note: `checks failed: ${failed.map((c) => c.cmd).join(', ')}` });
  return setStatus(task.id, 'review', { run, note: run.diffstat || 'done' });
}
