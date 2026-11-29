import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';

const root = sandbox();
const T = await import('../src/lib/tasks.js');
const L = await import('../src/lib/ledger.js');

const base = {
  project: 'pulse-support-360',
  title: 'Add Slack alerts for failed SOM orders',
  type: 'implement',
  acceptance: ['Failed order posts to #ops within 60s', 'Unit tests pass'],
  body: 'Use the existing webhook client.',
};

test('proposed tasks are not approved until a human approves', () => {
  const t = T.proposeTask(base);
  assert.equal(t.effective_status, 'proposed');
  assert.equal(t.worker, 'antigravity-a');
  const a = T.approveTask(t.id, 'tester');
  assert.equal(a.effective_status, 'approved');
});

test('tasks without acceptance criteria are refused', () => {
  assert.throws(() => T.proposeTask({ ...base, acceptance: [] }), /acceptance/);
});

test('editing an approved task voids the approval', () => {
  const t = T.proposeTask(base);
  T.approveTask(t.id, 'tester');
  const r = T.reviseTask(t.id, { title: 'Add Slack and email alerts for failed SOM orders' });
  assert.equal(r.effective_status, 'proposed');
});

test('hand-editing the task file also voids the approval', () => {
  const t = T.proposeTask(base);
  T.approveTask(t.id, 'tester');
  const f = path.join(root, 'tasks', `${t.id}.md`);
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('existing webhook', 'brand new webhook'));
  const r = T.readTask(t.id);
  assert.equal(r.effective_status, 'proposed');
  assert.equal(r.approval_note, 'changed since approval');
});

test('a forged approval file is rejected', () => {
  const t = T.proposeTask(base);
  fs.writeFileSync(path.join(root, 'approvals', `${t.id}.json`),
    JSON.stringify({ id: t.id, hash: t.hash, by: 'planner', at: new Date().toISOString(), sig: 'f'.repeat(64) }));
  assert.equal(T.readTask(t.id).effective_status, 'proposed');
});

test('client projects can never go to free models', () => {
  assert.throws(() => T.proposeTask({ ...base, project: 'mcm-ecommerce', worker: 'opencode-free' }), /not allowed on client/);
});

test('destructive tasks need a second yes', () => {
  const t = T.proposeTask({ ...base, title: 'Deploy the alert service to production' });
  assert.equal(t.risk, 'high');
  assert.throws(() => T.approveTask(t.id, 'tester'), (e) => e.needsSecond === true);
  assert.equal(T.approveTask(t.id, 'tester', { second: true }).effective_status, 'approved');
});

test('weekly reset is computed in local time', () => {
  // Sunday 29 Nov 2026 10:00 Zurich -> next Thursday 09:00 Zurich = 08:00 UTC.
  const now = new Date('2026-11-29T09:00:00Z');
  const r = L.nextWeeklyReset({ day: 'thu', time: '09:00' }, 'Europe/Zurich', now);
  assert.equal(r.toISOString(), '2026-12-03T08:00:00.000Z');
});

test('usage reports from before the last reset are ignored', () => {
  L.reportUsage('claude', 80);
  const c = L.capacity().find((p) => p.id === 'claude');
  assert.equal(c.used_pct, 80);
  const later = new Date(Date.now() + 8 * 864e5);
  const c2 = L.capacity(later).find((p) => p.id === 'claude');
  assert.equal(c2.used_pct, null);
});
