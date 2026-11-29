import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sandbox } from './helpers.js';

sandbox();
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-home-'));
process.env.HOME = home; process.env.USERPROFILE = home;
const { emit } = await import('../src/lib/events.js');
const { monthSpend, claudeBudgetReached } = await import('../src/lib/spend.js');
const A = await import('../src/lib/accounts.js');

test('spending guard stops Claude runs at 95% of the monthly credit', () => {
  assert.equal(claudeBudgetReached(), false);
  emit('run_usage', { pool: 'claude-sdk', cost_usd: 12 });
  assert.equal(claudeBudgetReached(), false);
  emit('run_usage', { pool: 'claude-sdk', cost_usd: 7.5 });
  assert.equal(monthSpend(), 19.5);
  assert.equal(claudeBudgetReached(), true);
});

test('connect targets: Claude plus one per Google profile, nothing else', () => {
  assert.deepEqual(A.targets().map((t) => t.id), ['claude', 'antigravity-a', 'antigravity-b', 'antigravity-c']);
  assert.throws(() => A.connect('nope'), A.AccountError);
});

test('live usage button writes the status line once and leaves a custom one alone', () => {
  const r = A.setupStatusline();
  assert.ok(r.ok);
  const file = path.join(home, '.claude', 'settings.json');
  assert.match(JSON.parse(fs.readFileSync(file, 'utf8')).statusLine.command, /claude-statusline\.js/);
  assert.ok(A.setupStatusline().ok); // idempotent
  fs.writeFileSync(file, JSON.stringify({ statusLine: { type: 'command', command: 'my-own.sh' } }));
  assert.throws(() => A.setupStatusline(), /own Claude status line/);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).statusLine.command, 'my-own.sh');
});
