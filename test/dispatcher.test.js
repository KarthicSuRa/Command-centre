import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import YAML from 'yaml';
import { sandbox } from './helpers.js';

const root = sandbox();

// A real git repo for the project, and fake workers that behave like CLIs.
const repo = path.join(root, 'pulse-repo');
fs.mkdirSync(repo);
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
fs.writeFileSync(path.join(repo, 'README.md'), '# pulse\n');
execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.'], { cwd: repo });
execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init'], { cwd: repo });

const card = path.join(root, 'projects', 'pulse-support-360.md');
fs.writeFileSync(card, fs.readFileSync(card, 'utf8')
  .replace('repo: ""', `repo: "${repo}"`)
  .replace('checks: []', 'checks: ["test -f hello.txt"]'));

const wfile = path.join(root, 'config', 'workers.yaml');
const w = YAML.parse(fs.readFileSync(wfile, 'utf8'));
w.workers.fake = { pool: 'opencode-free', data_classes: ['own'], command: [process.execPath, '-e',
  "require('fs').writeFileSync('hello.txt','hi'); console.log('secret?', process.env.CC_APPROVAL_SECRET || 'none'); console.log('done')"] };
w.workers.asker = { pool: 'opencode-free', data_classes: ['own'], command: [process.execPath, '-e', "console.log('NEEDS_INPUT: which Slack channel?')"] };
w.workers.missing = { pool: 'opencode-free', data_classes: ['own'], command: ['definitely-not-a-cli'] };
fs.writeFileSync(wfile, YAML.stringify(w));

const T = await import('../src/lib/tasks.js');
const D = await import('../src/dispatcher/index.js');

const spec = (worker, title) => ({
  project: 'pulse-support-360', title, type: 'implement', worker, body: 'Create hello.txt', acceptance: ['hello.txt exists'],
});

test('unapproved tasks never run', async () => {
  const t = T.proposeTask(spec('fake', 'Create the hello file A'));
  assert.deepEqual(await D.tick(), []);
  await D.drain();
  assert.equal(T.readTask(t.id).status, 'proposed');
  T.dropTask(t.id, 'test');
});

test('approved task runs in a worktree, passes checks, lands on its own branch', async () => {
  const t = T.proposeTask(spec('fake', 'Create the hello file B'));
  T.approveTask(t.id, 'tester');
  assert.deepEqual(await D.tick(), [t.id]);
  await D.drain();
  const done = T.readTask(t.id);
  assert.equal(done.status, 'review', done.note);
  assert.equal(done.run.branch, `cc/${t.id}`);
  assert.deepEqual(done.run.checks, [{ cmd: 'test -f hello.txt', ok: true }]);
  // main is untouched; the branch has the commit.
  assert.ok(!fs.existsSync(path.join(repo, 'hello.txt')));
  assert.match(execFileSync('git', ['log', '--oneline', `cc/${t.id}`], { cwd: repo, encoding: 'utf8' }), new RegExp(`cc ${t.id}`));
  // The worker never saw the approval secret.
  assert.match(fs.readFileSync(path.join(root, done.run.log), 'utf8'), /secret\? none/);
  // Approval is consumed: accepting moves it to done, nothing reruns.
  T.acceptTask(t.id, 'tester');
  assert.equal(T.readTask(t.id).status, 'done');
});

test('a worker question becomes needs_input', async () => {
  const t = T.proposeTask(spec('asker', 'Ask which channel to use'));
  T.approveTask(t.id, 'tester');
  await D.tick(); await D.drain();
  const r = T.readTask(t.id);
  assert.equal(r.status, 'needs_input');
  assert.equal(r.note, 'which Slack channel?');
});

test('a missing CLI fails cleanly', async () => {
  const t = T.proposeTask(spec('missing', 'Run with a missing binary'));
  T.approveTask(t.id, 'tester');
  await D.tick(); await D.drain();
  const r = T.readTask(t.id);
  assert.equal(r.status, 'failed');
  assert.match(r.note, /could not start/);
});

test('dependencies wait for their parent', async () => {
  const a = T.proposeTask(spec('asker', 'Parent task waits for input'));
  const b = T.proposeTask({ ...spec('fake', 'Child task after parent'), depends_on: [a.id] });
  T.approveTask(a.id, 't'); T.approveTask(b.id, 't');
  const started = await D.tick(); await D.drain();
  assert.deepEqual(started, [a.id]);
  assert.equal(T.readTask(b.id).effective_status, 'approved');
});

test('pause stops dispatching', async () => {
  const { updateState } = await import('../src/lib/ledger.js');
  updateState((s) => { s.paused = true; });
  const t = T.proposeTask(spec('fake', 'Should wait while paused'));
  T.approveTask(t.id, 't');
  assert.deepEqual(await D.tick(), []);
  updateState((s) => { s.paused = false; });
});

test('demo tasks are never dispatched', async () => {
  const { seedDemo, clearDemo } = await import('../src/lib/demo.js');
  seedDemo();
  const started = await D.tick(); await D.drain();
  assert.deepEqual(started.filter((id) => T.readTask(id)?.proposed_by === 'demo'), []);
  assert.ok(clearDemo() >= 9);
});
