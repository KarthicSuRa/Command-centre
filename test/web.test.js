import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sandbox } from './helpers.js';

const root = sandbox();
// Fake `claude` that records how the headless planner is invoked.
const fake = path.join(root, 'fake-claude.sh');
const argsFile = path.join(root, 'planner-args.txt');
fs.writeFileSync(fake, `#!/bin/sh\nprintf '%s\\n' "$@" > ${argsFile}\nenv > ${argsFile}.env\n`, { mode: 0o755 });
process.env.CC_PLANNER_BIN = fake;
process.env.CC_WEB_TOKEN = 'tok';
const { createServer } = await import('../src/web/server.js');
const T = await import('../src/lib/tasks.js');

const srv = createServer().listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
const auth = { authorization: 'Bearer tok', 'content-type': 'application/json' };

test('API requires the token', async () => {
  assert.equal((await fetch(`${base}/api/state`)).status, 401);
  assert.equal((await fetch(`${base}/api/state`, { headers: auth })).status, 200);
});

test('approve and drop through the API', async () => {
  const t = T.proposeTask({ project: 'pulse-support-360', title: 'Add billing page skeleton', type: 'implement', body: 'x', acceptance: ['page renders'] });
  const r = await (await fetch(`${base}/api/tasks/${t.id}/go`, { method: 'POST', headers: auth })).json();
  assert.match(r.text, /Approved/);
  const s = await (await fetch(`${base}/api/state`, { headers: auth })).json();
  assert.equal(s.tasks.find((x) => x.id === t.id).status, 'approved');
});

test('a hint from the dashboard starts the headless planner with only cc tools and no secrets', async () => {
  const r = await (await fetch(`${base}/api/command`, { method: 'POST', headers: auth, body: JSON.stringify({ text: 'Pulse: onboarding emails' }) })).json();
  assert.match(r.text, /planning/);
  for (let i = 0; i < 40 && !fs.existsSync(argsFile); i += 1) await new Promise((res) => setTimeout(res, 50));
  const args = fs.readFileSync(argsFile, 'utf8');
  assert.match(args, /--allowedTools\nmcp__cc\n/);
  assert.match(args, /--model\nopus/);
  assert.match(args, /Planner/); // skill inlined
  const env = fs.readFileSync(`${argsFile}.env`, 'utf8');
  assert.doesNotMatch(env, /CC_APPROVAL_SECRET|CC_WEB_TOKEN/);
});

test('static files are served and path traversal is blocked', async () => {
  assert.equal((await fetch(`${base}/`)).status, 200);
  assert.equal((await fetch(`${base}/../../config/workers.yaml`)).status, 404);
  srv.close();
});
