// Antigravity IDE windows (Google accounts B and C, optionally A).
//
// The dispatcher never drives an IDE. It marks an approved task "waiting for IDE B"; the agent
// in that window, started by you, asks for it over MCP (next_task), works on branch cc/Tn in
// the project repo, commits, and calls report_done. The dispatcher then runs the same checks and
// Sonnet review as for agy runs. If the review asks for a fix, the task goes back to the same
// window's queue with the feedback.
import fs from 'node:fs';
import path from 'node:path';
import { P } from '../lib/paths.js';
import { config } from '../lib/config.js';
import { getProject } from '../lib/projects.js';
import { listTasks, readTask, setStatus, TaskError } from '../lib/tasks.js';
import { emit } from '../lib/events.js';
import { git, runProcess, workerEnv, helper, reviewPrompt, header, shell, tail, buildPrompt } from './runner.js';

export const isIde = (workerName) => config().workers[workerName]?.kind === 'ide';
export const ideWorkerFor = (account) => Object.entries(config().workers).find(([, w]) => w.kind === 'ide' && String(w.account).toUpperCase() === String(account).toUpperCase())?.[0];

const stage = (t, name, extra = {}) => emit('stage', { task: t.id, pool: t.pool, worker: t.worker, stage: name, ...extra });

// Dispatcher: approved task for an IDE worker -> waiting in that window's queue.
export function handOff(task) {
  const project = getProject(task.project);
  let base = null;
  try { base = git(project.repo, ['rev-parse', 'HEAD']); } catch { /* no repo: the agent works without git */ }
  const run = { mode: 'ide', worker: task.worker, account: config().workers[task.worker].account, handed_at: new Date().toISOString(), base, branch: `cc/${task.id}`, attempts: 1, claimed: false, reported: false };
  setStatus(task.id, 'running', { run });
  emit('run_started', { task: task.id, pool: task.pool, worker: task.worker, mode: 'ide' });
  stage(task, 'waiting_ide', { account: run.account });
}

// What waits for one window, oldest first.
export function ideQueue(account, project = null) {
  const w = ideWorkerFor(account);
  return listTasks({ status: 'running' }).filter((t) => t.worker === w && t.run?.mode === 'ide' && (!project || t.project === project));
}

// MCP next_task: give the agent its next task and the exact instructions.
export function claimNext(account, onlyProject = null) {
  const q = ideQueue(account, onlyProject);
  const t = q.find((x) => x.run.claimed && !x.run.reported) || q.find((x) => !x.run.claimed); // finish the open one first
  if (!t) return null;
  const project = getProject(t.project);
  const run = { ...t.run, claimed: true, claimed_at: t.run.claimed_at || new Date().toISOString() };
  setStatus(t.id, 'running', { run });
  stage(t, run.attempts > 1 ? 'fixing' : 'working', { attempt: run.attempts, account });
  const gitSteps = run.base ? [
    '## Git (do this first)',
    `Repo: ${project.repo}`,
    '1. If the working tree has uncommitted changes, stop and call report_done with status "blocked" asking what to do.',
    run.attempts > 1 ? `2. git switch ${run.branch}` : `2. git switch -c ${run.branch} ${run.base}`,
    '3. Make the change, then commit everything on that branch with a short message.',
    '4. Do not push, merge or switch other branches. Leave the branch for review.',
  ].join('\n') : '## Workspace\nThis project has no git repo set. Make the change, then report what you did.';
  return {
    id: t.id,
    title: t.title,
    project: project.name,
    repo: project.repo || null,
    attempt: run.attempts,
    instructions: [
      buildPrompt(t, project).replace('- Work only inside the current directory. It is a throwaway git worktree on its own branch.', `- Work only in ${project.repo || 'the project folder'}, on branch ${run.branch}.`)
        .replace(/- If the task needs any of those, or you are blocked, stop and end with one line:\n {2}NEEDS_INPUT: <your question>/, '- If the task needs any of those, or you are blocked, call report_done with status "blocked" and your question.'),
      run.feedback ? `\n## Fix needed (attempt ${run.attempts})\nYour previous attempt is on ${run.branch}. Fix only this:\n${run.feedback}` : '',
      '', gitSteps,
      '', `When finished, call report_done with id "${t.id}" and a short summary of what changed. Then call next_task for the next one; stop when it says the queue is empty.`,
    ].join('\n'),
  };
}

// "Add to project": write the workspace MCP config Antigravity reads (<repo>/.agents/mcp_config.json),
// keep it out of git with .git/info/exclude (never committed to the client repo).
export function connectProject(slug, cliPath) {
  const project = getProject(slug);
  if (!project) throw new TaskError(`No project "${slug}".`);
  const acct = String(project.google_account || '').toUpperCase();
  const w = config().google_accounts?.[acct];
  if (!w || config().workers[w]?.kind !== 'ide') throw new TaskError(`${project.name} isn't on an IDE account. Set its Google account to one that works in the IDE first.`);
  if (!project.repo || !fs.existsSync(project.repo)) throw new TaskError(`Set ${project.name}'s repo folder first.`);
  const dir = path.join(project.repo, '.agents');
  const file = path.join(dir, 'mcp_config.json');
  let cur = { mcpServers: {} };
  if (fs.existsSync(file)) { try { cur = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { throw new TaskError(`${file} isn't valid JSON; fix or remove it first.`); } }
  cur.mcpServers = { ...(cur.mcpServers || {}), 'command-centre': { command: process.execPath, args: [cliPath, 'mcp-ide', acct, '--project', slug] } };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(cur, null, 2) + '\n');
  try {
    const exclude = path.join(git(project.repo, ['rev-parse', '--git-dir']), 'info', 'exclude');
    const abs = path.isAbsolute(exclude) ? exclude : path.join(project.repo, exclude);
    const txt = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
    if (!txt.includes('.agents/mcp_config.json')) { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.appendFileSync(abs, `${txt && !txt.endsWith('\n') ? '\n' : ''}.agents/mcp_config.json\n`); }
  } catch { /* not a git repo: nothing to exclude */ }
  return { ok: true, file, account: acct, message: `Added to ${project.name}. Open that folder in your Antigravity window for account ${acct}, reload MCP servers, then tell the agent: "work through my Command Centre queue".` };
}

export function ideStatus() {
  const cfg = config();
  return Object.entries(cfg.workers).filter(([, w]) => w.kind === 'ide').map(([name, w]) => {
    const used = Object.entries(cfg.google_accounts || {}).some(([, v]) => v === name);
    const q = ideQueue(w.account);
    return { worker: name, account: w.account, in_use: used, waiting: q.filter((t) => !t.run.claimed).length, in_progress: q.filter((t) => t.run.claimed && !t.run.reported).length, checking: q.filter((t) => t.run.reported).length };
  });
}

// MCP report_done: the agent says it's finished (or blocked). Checks and review run in the dispatcher.
export function report(account, id, { status = 'done', summary = '', question = '' } = {}, project = null) {
  const t = readTask(id);
  const w = ideWorkerFor(account);
  if (!t || t.worker !== w || (project && t.project !== project) || t.status !== 'running' || t.run?.mode !== 'ide') throw new TaskError(`${id} isn't a running task for IDE window ${account}.`);
  if (!t.run.claimed) throw new TaskError(`${id} hasn't been picked up yet. Call next_task first.`);
  if (status === 'blocked') {
    emit('run_finished', { task: id, pool: t.pool, status: 'needs_input', attempts: t.run.attempts });
    return setStatus(id, 'needs_input', { run: { ...t.run, reported: true, summary }, note: (question || summary || 'The IDE agent is blocked.').slice(0, 500) });
  }
  return setStatus(id, 'running', { run: { ...t.run, reported: true, reported_at: new Date().toISOString(), summary: summary.slice(0, 2000) } });
}

const finishing = new Set();

// Dispatcher tick: tasks reported done -> checks + review on a detached worktree of cc/Tn.
export async function finishReported() {
  for (const t of listTasks({ status: 'running' }).filter((x) => x.run?.mode === 'ide' && x.run.reported && !finishing.has(x.id))) {
    finishing.add(t.id);
    try { await finishOne(t); } catch (e) { setStatus(t.id, 'failed', { note: `after the IDE run: ${e.message}` }); } finally { finishing.delete(t.id); }
  }
}

async function finishOne(t) {
  const cfg = config();
  const loop = { review: true, reviewer: 'claude-reviewer', max_fix_attempts: 1, review_types: ['implement', 'test', 'boilerplate'], ...(cfg.loop || {}) };
  const project = getProject(t.project);
  const run = { ...t.run };
  const runDir = path.join(P.runs, t.id);
  fs.mkdirSync(runDir, { recursive: true });
  const logFile = path.join(runDir, 'log.txt');
  run.log = path.relative(P.root, logFile);
  header(logFile, `IDE ${run.account} reported back (attempt ${run.attempts})`);
  fs.appendFileSync(logFile, `${run.summary || '(no summary)'}\n`);
  const done = (status, note) => {
    run.finished = new Date().toISOString();
    emit('run_finished', { task: t.id, pool: t.pool, status, attempts: run.attempts, minutes: Math.round((Date.parse(run.finished) - Date.parse(run.handed_at)) / 600) / 100 });
    return setStatus(t.id, status, { run, note });
  };
  const again = (feedback) => {
    stage(t, 'waiting_ide', { account: run.account, attempt: run.attempts + 1 });
    return setStatus(t.id, 'running', { run: { ...run, attempts: run.attempts + 1, claimed: false, reported: false, feedback: feedback.slice(0, 3000) }, note: `sent back to IDE ${run.account} for a fix` });
  };
  const canFix = run.attempts < 1 + Math.max(0, loop.max_fix_attempts);

  if (!run.base) return done('review', run.summary || 'done in the IDE');
  let head;
  try { head = git(project.repo, ['rev-parse', '--verify', run.branch]); } catch {
    return canFix ? again(`Branch ${run.branch} doesn't exist in ${project.repo}. Create it from ${run.base}, commit the work there, then report again.`) : done('failed', `no branch ${run.branch} found`);
  }
  if (head === run.base) return canFix ? again(`Nothing is committed on ${run.branch}. Commit your changes on that branch, then report again.`) : done('failed', 'no commits on the task branch');

  // Detached worktree: works even while the branch is checked out in the IDE.
  const wt = path.join(P.worktrees, `${t.id}-check`);
  try { git(project.repo, ['worktree', 'remove', '--force', wt]); } catch { /* none yet */ }
  fs.mkdirSync(P.worktrees, { recursive: true });
  git(project.repo, ['worktree', 'add', '--detach', wt, run.branch]);
  try {
    const stat = git(wt, ['diff', '--stat', `${run.base}..HEAD`]);
    run.diffstat = stat ? stat.split('\n').pop().trim() : 'no changes';
    stage(t, 'checking', { attempt: run.attempts });
    const checks = [];
    for (const c of project.checks || []) {
      header(logFile, `check: ${c}`);
      const [sh, args] = shell(c);
      const r = await runProcess(sh, args, { cwd: wt, env: workerEnv({}), logFile, minutes: 15 });
      checks.push({ cmd: c, ok: r.code === 0, out: tail(r.out, 2000) });
    }
    run.checks = checks.map(({ cmd, ok }) => ({ cmd, ok }));
    const failed = checks.filter((c) => !c.ok);
    if (failed.length) {
      const fb = `These checks failed:\n${failed.map((c) => `$ ${c.cmd}\n${c.out}`).join('\n\n')}`;
      return canFix ? again(fb) : done('failed', `checks failed: ${failed.map((c) => c.cmd).join(', ')}`);
    }
    if (!loop.review || !loop.review_types.includes(t.type)) return done('review', run.diffstat);
    stage(t, 'reviewing', { attempt: run.attempts });
    header(logFile, `review (${loop.reviewer})`);
    const rv = await helper(loop.reviewer, reviewPrompt(t, git(wt, ['diff', `${run.base}..HEAD`]), checks), { task: t, cwd: wt, logFile, minutes: 10 });
    if (rv.skipped) return done('review', `${run.diffstat}. Automatic review skipped (${rv.skipped}).`);
    const m = /VERDICT:\s*(PASS|FIX)\s*:?\s*([\s\S]*)$/i.exec(rv.text.trim());
    const verdict = m ? m[1].toUpperCase() : 'UNCLEAR';
    const notes = (m?.[2] || rv.text).trim().slice(0, 1500);
    run.review = { verdict, notes: notes.slice(0, 600), attempt: run.attempts };
    emit('review_verdict', { task: t.id, pool: t.pool, verdict, attempt: run.attempts });
    if (verdict === 'PASS') return done('review', `${run.diffstat}. Reviewer: all criteria met.`);
    if (verdict === 'FIX' && canFix) return again(notes);
    return done('review', `${run.diffstat}. Reviewer still has concerns: ${notes.slice(0, 300)}`);
  } finally {
    try { git(project.repo, ['worktree', 'remove', '--force', wt]); } catch { /* leave it */ }
  }
}
