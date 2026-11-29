import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseEnv, loadEnv } from '../src/lib/dotenv.js';
import { TOKEN_RE, explain } from '../src/bot/doctor.js';

const FAKE = '123456789:' + 'A'.repeat(35);

test('parseEnv handles Windows quirks', () => {
  const v = parseEnv(`﻿TELEGRAM_BOT_TOKEN = "${FAKE}" \r\nexport TELEGRAM_OWNER_ID=7194597496   # me\r\n# comment\r\ntelegram_x: y`);
  assert.equal(v.TELEGRAM_BOT_TOKEN, FAKE);
  assert.equal(v.TELEGRAM_OWNER_ID, '7194597496');
  assert.equal(v.TELEGRAM_X, 'y');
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

test('doctor helpers', () => {
  assert.ok(TOKEN_RE.test(FAKE));
  assert.ok(!TOKEN_RE.test(FAKE + ' '));
  assert.match(explain('Unauthorized'), /BotFather/);
  assert.match(explain('Bad Request: chat not found'), /press Start/);
  assert.match(explain('Conflict: terminated by other getUpdates request'), /Another copy/);
});

test('network reasons are explained', async () => {
  const { netReason, explainNet } = await import('../src/bot/doctor.js');
  const e = new TypeError('fetch failed'); e.cause = { code: 'SELF_SIGNED_CERT_IN_CHAIN', message: 'self-signed certificate in certificate chain' };
  assert.match(netReason(e), /SELF_SIGNED/);
  assert.match(explainNet(netReason(e)), /use-system-ca/);
  assert.match(explainNet('UND_ERR_CONNECT_TIMEOUT'), /proxy/);
});
