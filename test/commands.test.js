import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';

const root = sandbox();
process.env.CC_PLANNER_BIN = 'definitely-not-claude'; // never launch a real planner in tests
const C = await import('../src/bot/commands.js');
const T = await import('../src/lib/tasks.js');
const { render } = await import('../src/bot/telegram.js');

test('parsing: commands vs free-text hints', () => {
  assert.deepEqual(C.parse('go 12'), { cmd: 'go', ids: ['T12'] });
  assert.deepEqual(C.parse('go'), { cmd: 'go', ids: [] });
  assert.deepEqual(C.parse('edit 3: use the webhook'), { cmd: 'edit', ids: ['T3'], arg: 'use the webhook' });
  assert.equal(C.parse('plan: slack alerts').arg, 'slack alerts');
  assert.equal(C.parse('show me the pulse backlog').cmd, 'plan');
  assert.equal(C.parse('good idea, add retries to the export').cmd, 'plan');
  assert.deepEqual(C.parse('usage claude 40%'), { cmd: 'usage', pool: 'claude', pct: 40 });
});

test('a hint lands in the inbox', () => {
  const r = C.handle('Pulse: add Slack alerts for failed SOM orders');
  assert.match(r.text, /inbox|planning/);
  const files = fs.readdirSync(path.join(root, 'inbox')).filter((f) => f.endsWith('.md'));
  assert.equal(files.length, 1);
});

test('go approves all proposed; risky ones need yes', () => {
  const a = T.proposeTask({ project: 'pulse-support-360', title: 'Write the alert formatter', type: 'implement', body: 'x', acceptance: ['formats'] });
  const b = T.proposeTask({ project: 'pulse-support-360', title: 'Deploy alert service', type: 'implement', body: 'x', acceptance: ['live'] });
  const r = C.handle('go');
  assert.match(r.text, new RegExp(`Approved ${a.id}`));
  assert.match(r.text, /touches: deploy/);
  assert.equal(T.readTask(b.id).effective_status, 'proposed');
  assert.match(C.handle('yes').text, /one by one/);
  C.handle(`yes ${b.id.slice(1)}`);
  assert.equal(T.readTask(b.id).effective_status, 'approved');
});

test('proposal notifications carry Go/Drop buttons', () => {
  const t = T.proposeTask({ project: 'command-centre', title: 'Add capacity gauge colours', type: 'implement', body: 'x', acceptance: ['colours'] });
  const msg = render({ type: 'task_proposed', task: t.id });
  assert.match(msg.text, /New proposal/);
  assert.equal(msg.buttons[0][0].data, `go:${t.id}`);
});

test('status and capacity summaries render', () => {
  assert.match(C.handle('status').text, /Waiting for you|Running/);
  assert.match(C.handle('capacity').text, /Claude Pro/);
  assert.match(C.handle('drop').text, /Which task/);
});
