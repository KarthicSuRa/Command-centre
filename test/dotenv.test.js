import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseEnv, loadEnv } from '../src/lib/dotenv.js';

const FAKE = '123456789:' + 'A'.repeat(35);

test('parseEnv handles Windows quirks', () => {
  const v = parseEnv(`﻿CC_WEB_TOKEN = "${FAKE}" \r\nexport CC_OWNER=7194597496   # me\r\n# comment\r\ncc_x: y`);
  assert.equal(v.CC_WEB_TOKEN, FAKE);
  assert.equal(v.CC_OWNER, '7194597496');
  assert.equal(v.CC_X, 'y');
});

test('loadEnv reads UTF-16 .env.txt and warns', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-'));
  const body = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`CC_TEST_ONLY_KEY=${FAKE}\r\n`, 'utf16le')]);
  fs.writeFileSync(path.join(dir, '.env.txt'), body);
  delete process.env.CC_TEST_ONLY_KEY;
  const r = loadEnv(dir);
  assert.equal(process.env.CC_TEST_ONLY_KEY, FAKE);
  assert.equal(r.encoding, 'utf16le');
  assert.equal(r.warnings.length, 2);
  assert.deepEqual(r.keys, ['CC_TEST_ONLY_KEY']);
  delete process.env.CC_TEST_ONLY_KEY;
});
