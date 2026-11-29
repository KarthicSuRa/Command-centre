import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sandbox } from './helpers.js';

sandbox();
// A fake `opencode` on PATH that answers like the real CLI.
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-bin-'));
fs.writeFileSync(path.join(bin, 'opencode'), `#!/bin/sh
case "$1" in
  --version) echo "1.19.4";;
  models) printf 'opencode/claude-sonnet-5\\nopencode/deepseek-v4.1-flash-free\\nopencode/big-pickle\\nopencode/new-thing-free\\n';;
  run) echo "OK";;
esac
`, { mode: 0o755 });
process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
const OC = await import('../src/lib/opencode.js');
const { updateWorkerModel } = await import('../src/lib/configedit.js');
const { config } = await import('../src/lib/config.js');

test('lists only free models, with their data policy', () => {
  const s = OC.status();
  assert.equal(s.installed, true);
  assert.deepEqual(s.models.map((m) => m.id), ['opencode/deepseek-v4.1-flash-free', 'opencode/big-pickle', 'opencode/new-thing-free']);
  assert.match(s.models[0].policy, /zero retention/);
  assert.match(s.models[2].policy, /check opencode/);
});

test('picking a model saves it, and a test run answers', async () => {
  updateWorkerModel('opencode-free', 'opencode/big-pickle');
  assert.equal(config().workers['opencode-free'].model, 'opencode/big-pickle');
  assert.equal(config().workers['opencode-free'].data_classes.includes('client'), false);
  assert.throws(() => updateWorkerModel('opencode-free', 'rm -rf /'), /Pick a model/);
  assert.equal((await OC.tryModel('opencode/big-pickle')).ok, true);
});
