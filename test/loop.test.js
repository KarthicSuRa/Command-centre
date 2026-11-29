import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import YAML from 'yaml';
import { sandbox } from './helpers.js';

const root = sandbox();
const repo = path.join(root, 'repo');
fs.mkdirSync(repo);
const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo });
g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n'); g('add', '.'); g('commit', '-qm', 'init');

const card = path.join(root, 'projects', 'command-centre.md');
fs.writeFileSync(card, fs.readFileSync(card, 'utf8').replace('repo: ""', `repo: "${repo}"`));

// Fake CLIs. The worker appends a line per attempt; the reviewer asks for one fix, then passes,
// and reports usage the way `claude --output-format json` does.
const state = path.join(root, 'reviews.txt');
const node = process.execPath;
const json = (result, cost) => `console.log(JSON.stringify({type:'result',result:${JSON.stringify(result)},total_cost_usd:${cost},usage:{input_tokens:1000,output_tokens:200}}))`;
const wf = path.join(root, 'config', 'workers.yaml');
const W = YAML.parse(fs.readFileSync(wf, 'utf8'));
W.workers['fake-worker'] = { pool: 'antigravity-b', data_classes: ['own'], command: [node, '-e', "require('fs').appendFileSync('work.txt','attempt\\n'); console.log('done')"] };
W.workers['fake-reviewer'] = { pool: 'claude-sdk', data_classes: ['own'], command: [node, '-e',
  `const fs=require('fs'),f=${JSON.stringify(state)};const n=fs.existsSync(f)?fs.readFileSync(f,'utf8').length:0;fs.appendFileSync(f,'x');` +
  `const r=n===0?'criterion 1 not met\\nVERDICT: FIX also write the README line':'all met\\nVERDICT: PASS';${json('__R__', 0.012).replace('"__R__"', 'r')}`] };
W.workers['fake-triage'] = { pool: 'claude-sdk', data_classes: ['own'], command: [node, '-e', json('The test script is missing from package.json; add it.', 0.001)] };
W.workers['failing-worker'] = { pool: 'antigravity-b', data_classes: ['own'], command: [node, '-e', "console.error('boom'); process.exit(3)"] };
fs.writeFileSync(wf, YAML.stringify(W));
const sf = path.join(root, 'config', 'settings.yaml');
const Sx = YAML.parse(fs.readFileSync(sf, 'utf8'));
Sx.loop = { review: true, reviewer: 'fake-reviewer', triage: 'fake-triage', max_fix_attempts: 1, review_types: ['implement'] };
fs.writeFileSync(sf, YAML.stringify(Sx));

const T = await import('../src/lib/tasks.js');
const { runTask } = await import('../src/dispatcher/runner.js');
const E = await import('../src/lib/events.js');

test('reviewer asks for a fix, the worker fixes it once, then it passes', async () => {
  const t = T.proposeTask({ project: 'command-centre', title: 'Write the work file', type: 'implement', worker: 'fake-worker', body: 'x', acceptance: ['work.txt exists'] });
  await runTask(T.readTask(t.id));
  const r = T.readTask(t.id);
  assert.equal(r.status, 'review', r.note);
  assert.equal(r.run.attempts, 2);
  assert.equal(r.run.review.verdict, 'PASS');
  assert.match(r.note, /after 1 automatic fix/);
  // The fix prompt carried the reviewer's feedback.
  assert.match(fs.readFileSync(path.join(root, 'runs', t.id, 'prompt-2.md'), 'utf8'), /also write the README line/);
  // Two commits on the task branch, main untouched.
  assert.equal(execFileSync('git', ['rev-list', '--count', `main..cc/${t.id}`], { cwd: repo, encoding: 'utf8' }).trim(), '2');
  const evs = E.readAll().filter((e) => e.task === t.id);
  assert.deepEqual(evs.filter((e) => e.type === 'stage').map((e) => e.stage), ['working', 'checking', 'reviewing', 'fixing', 'checking', 'reviewing']);
  const usage = evs.filter((e) => e.type === 'run_usage');
  assert.equal(usage.length, 2);
  assert.equal(usage[0].cost_usd, 0.012);
});

test('a failing run gets one retry, then Haiku explains why', async () => {
  const t = T.proposeTask({ project: 'command-centre', title: 'Run the failing worker', type: 'implement', worker: 'failing-worker', body: 'x', acceptance: ['never'] });
  await runTask(T.readTask(t.id));
  const r = T.readTask(t.id);
  assert.equal(r.status, 'failed');
  assert.equal(r.run.attempts, 2);
  assert.match(r.note, /exit code 3\. Why: The test script is missing/);
});

test('client boilerplate falls back to Haiku instead of being refused', () => {
  const t = T.proposeTask({ project: 'mcm-ecommerce', title: 'Write README for the cart cartridge', type: 'boilerplate', body: 'x', acceptance: ['README exists'] });
  assert.equal(t.worker, 'claude-haiku');
  assert.match(t.routing, /opencode-free isn't allowed on client/);
});
