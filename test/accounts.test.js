import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sandbox } from './helpers.js';

sandbox();
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-home-'));
process.env.HOME = home; process.env.USERPROFILE = home;
const { claudeGuard } = await import('../src/lib/spend.js');
const L = await import('../src/lib/ledger.js');
const A = await import('../src/lib/accounts.js');

test('Claude runs pause before the share of the Pro week you keep', () => {
  assert.equal(claudeGuard().paused, false); // no live usage yet: nothing to go on
  L.reportUsage('claude', 60, { source: 'claude-code', five_hour_pct: 20 });
  assert.equal(claudeGuard().paused, false);
  L.reportUsage('claude', 72, { source: 'claude-code', five_hour_pct: 20 });
  assert.match(claudeGuard().reason, /weekly Claude use is 72%/);
  L.reportUsage('claude', 40, { source: 'claude-code', five_hour_pct: 85, five_hour_resets_at: new Date(Date.now() + 3600e3).toISOString() });
  assert.match(claudeGuard().reason, /5-hour/);
  L.reportUsage('claude', 40, { source: 'claude-code', five_hour_pct: 10 });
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
  // "Keep mine and turn on": ours records usage, then shows yours.
  fs.writeFileSync(file, JSON.stringify({ statusLine: { type: 'command', command: 'echo MINE' } }));
  assert.ok(A.setupStatusline({ keepMine: true }).ok);
  assert.equal(JSON.parse(fs.readFileSync(A.CHAIN_FILE(), 'utf8')).command, 'echo MINE');
});

test('chained status line records usage and prints your own line', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/reporters/claude-statusline.js');
  const input = JSON.stringify({ rate_limits: { seven_day: { used_percentage: 33, resets_at: Math.floor(Date.now() / 1000) + 86400 } } });
  const out = execFileSync(process.execPath, [script], { input, env: { ...process.env }, encoding: 'utf8' });
  assert.equal(out.trim(), 'MINE');
  assert.equal(L.capacity().find((p) => p.id === 'claude').used_pct, 33);
});
