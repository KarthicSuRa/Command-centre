import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandbox } from './helpers.js';

const root = sandbox();
const here = path.dirname(fileURLToPath(import.meta.url));
const L = await import('../src/lib/ledger.js');
const { parseAgentJson } = await import('../src/dispatcher/runner.js');

test('Claude Code status line feeds real usage and reset times', () => {
  const resets = Math.floor(Date.now() / 1000) + 3 * 86400;
  const five = Math.floor(Date.now() / 1000) + 2 * 3600;
  const input = JSON.stringify({ model: { display_name: 'Opus' }, context_window: { used_percentage: 12 },
    rate_limits: { five_hour: { used_percentage: 23.5, resets_at: five }, seven_day: { used_percentage: 41.2, resets_at: resets } } });
  const out = execFileSync(process.execPath, [path.join(here, '../src/reporters/claude-statusline.js')], { input, env: { ...process.env, CC_ROOT: root }, encoding: 'utf8' });
  assert.equal(out, 'Opus · 5h 24% · week 41% · ctx 12%');
  const c = L.capacity().find((p) => p.id === 'claude');
  assert.equal(c.used_pct, 41.2);
  assert.equal(c.source, 'claude-code');
  assert.equal(c.five_hour_pct, 23.5);
  assert.equal(c.next_reset, new Date(resets * 1000).toISOString());
});

test('status line without rate limits (API key users) still prints and records nothing', () => {
  const out = execFileSync(process.execPath, [path.join(here, '../src/reporters/claude-statusline.js')], { input: '{"model":{"display_name":"Sonnet"}}', env: { ...process.env, CC_ROOT: root }, encoding: 'utf8' });
  assert.equal(out, 'Sonnet');
});

test('agy JSON result is understood: status, response, tokens', () => {
  const j = parseAgentJson('some log line\n{"conversation_id":"c1","status":"ERROR","response":"","error":{"message":"authentication required"},"usage":{"input_tokens":10,"output_tokens":5,"total_tokens":15}}');
  assert.equal(j.status, 'ERROR');
  assert.equal(j.usage.total_tokens, 15);
  const k = parseAgentJson('{\n  "status": "SUCCESS",\n  "response": "done",\n  "usage": {"total_tokens": 42}\n}');
  assert.equal(k.response, 'done');
});
