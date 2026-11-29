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
const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo, encoding: 'utf8' });
g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n'); g('add', '.'); g('commit', '-qm', 'init');
const card = path.join(root, 'projects', 'pulse-support-360.md');
fs.writeFileSync(card, fs.readFileSync(card, 'utf8').replace(/repo: "[^"]*"/, `repo: "${repo}"`).replace(/google_account: "[^"]*"/, 'google_account: "B"'));

const node = process.execPath;
const state = path.join(root, 'reviews.txt');
const wf = path.join(root, 'config', 'workers.yaml');
const W = YAML.parse(fs.readFileSync(wf, 'utf8'));
W.workers['fake-reviewer'] = { pool: 'claude', data_classes: ['own', 'client', 'public'], command: [node, '-e',
  `const fs=require('fs'),f=${JSON.stringify(state)};const n=fs.existsSync(f)?fs.readFileSync(f,'utf8').length:0;fs.appendFileSync(f,'x');` +
  "console.log(JSON.stringify({type:'result',result:n===0?'VERDICT: FIX add a newline at the end':'VERDICT: PASS',total_cost_usd:0}))"] };
fs.writeFileSync(wf, YAML.stringify(W));
const sf = path.join(root, 'config', 'settings.yaml');
const S = YAML.parse(fs.readFileSync(sf, 'utf8'));
S.loop = { review: true, reviewer: 'fake-reviewer', triage: false, max_fix_attempts: 1, review_types: ['implement'] };
fs.writeFileSync(sf, YAML.stringify(S));

const T = await import('../src/lib/tasks.js');
const D = await import('../src/dispatcher/index.js');
const I = await import('../src/dispatcher/ide.js');

test('a project on Google account B routes its Antigravity work to IDE window B', () => {
  const t = T.proposeTask({ project: 'pulse-support-360', title: 'Add a status badge', type: 'implement', body: 'x', acceptance: ['badge shows'] });
  assert.equal(t.worker, 'ide-b');
});

test('IDE window B: hand-off, next_task, commit, report, review asks a fix, second report passes', async () => {
  const t = T.readTask('T1');
  T.approveTask(t.id, 'test');
  assert.deepEqual(I.claimNext('B'), null); // not handed off yet
  await D.tick();
  assert.equal(T.readTask(t.id).run.mode, 'ide');
  assert.equal(I.claimNext('A'), null); // other windows never see it
  const job = I.claimNext('B');
  assert.equal(job.id, t.id);
  assert.match(job.instructions, /git switch -c cc\/T1/);
  assert.throws(() => I.report('C', t.id, { summary: 'x' }), /isn't a running task for IDE window C/);

  // What the IDE agent does.
  g('switch', '-q', '-c', 'cc/T1', T.readTask(t.id).run.base);
  fs.writeFileSync(path.join(repo, 'badge.txt'), 'badge'); g('add', '.'); g('commit', '-qm', 'badge');
  I.report('B', t.id, { summary: 'added badge.txt' });
  await I.finishReported();
  let r = T.readTask(t.id);
  assert.equal(r.status, 'running');
  assert.equal(r.run.attempts, 2);
  assert.equal(r.run.claimed, false);
  const fix = I.claimNext('B');
  assert.match(fix.instructions, /add a newline at the end/);
  assert.match(fix.instructions, /git switch cc\/T1/);
  fs.writeFileSync(path.join(repo, 'badge.txt'), 'badge\n'); g('commit', '-qam', 'newline');
  I.report('B', t.id, { summary: 'fixed' });
  await I.finishReported();
  r = T.readTask(t.id);
  assert.equal(r.status, 'review', r.note);
  assert.match(r.note, /all criteria met/);
  assert.equal(g('rev-parse', '--abbrev-ref', 'HEAD').trim(), 'cc/T1'); // your IDE branch untouched
});

test('blocked report asks you, restart does not fail waiting IDE tasks', async () => {
  const t = T.proposeTask({ project: 'pulse-support-360', title: 'Second change here', type: 'implement', body: 'x', acceptance: ['ok'] });
  T.approveTask(t.id, 'test');
  await D.tick();
  D.recoverOrphans();
  assert.equal(T.readTask(t.id).status, 'running');
  I.claimNext('B');
  I.report('B', t.id, { status: 'blocked', summary: '', question: 'Which colour?' });
  assert.equal(T.readTask(t.id).status, 'needs_input');
  assert.equal(T.readTask(t.id).note, 'Which colour?');
});

test('Add to IDE writes the workspace MCP config and keeps it out of git', () => {
  const r = I.connectProject('pulse-support-360', '/x/src/cli.js');
  const cfg = JSON.parse(fs.readFileSync(path.join(repo, '.agents', 'mcp_config.json'), 'utf8'));
  assert.deepEqual(cfg.mcpServers['command-centre'].args, ['/x/src/cli.js', 'mcp-ide', 'B', '--project', 'pulse-support-360']);
  assert.match(fs.readFileSync(path.join(repo, '.git', 'info', 'exclude'), 'utf8'), /\.agents\/mcp_config\.json/);
  assert.equal(g('status', '--porcelain').includes('.agents'), false);
  assert.match(r.message, /account B/);
  assert.throws(() => I.connectProject('command-centre', '/x'), /isn't on an IDE account/);
});

test('the IDE MCP server starts and lists its three tools', async () => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const transport = new StdioClientTransport({ command: process.execPath, args: [path.resolve('src/cli.js'), 'mcp-ide', 'B', '--project', 'pulse-support-360'], env: { ...process.env, CC_ROOT: root } });
  const c = new Client({ name: 't', version: '1' });
  await c.connect(transport);
  const tools = (await c.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(tools, ['my_queue', 'next_task', 'report_done']);
  const r = await c.callTool({ name: 'next_task', arguments: {} });
  assert.match(r.content[0].text, /empty/);
  await c.close();
});
