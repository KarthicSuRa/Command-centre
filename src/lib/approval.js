// The approval gate. An approval is an HMAC over (task id + content hash),
// signed with a key that only the human-facing processes (bot, web, cli) can read.
// The planner and workers never get the key, so they cannot approve anything,
// and any edit to an approved task changes its hash and voids the approval.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { P } from './paths.js';

export const KEY_FILE = process.env.CC_APPROVAL_KEY_FILE
  || path.join(os.homedir(), '.config', 'command-centre', 'approval.key');

export function ensureKey() {
  if (process.env.CC_APPROVAL_SECRET) return;
  if (fs.existsSync(KEY_FILE)) return;
  fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true, mode: 0o700 });
  fs.writeFileSync(KEY_FILE, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
}

function key() {
  if (process.env.CC_APPROVAL_SECRET) return process.env.CC_APPROVAL_SECRET;
  if (!fs.existsSync(KEY_FILE)) return null;
  return fs.readFileSync(KEY_FILE, 'utf8').trim();
}

function sign(id, hash, k) {
  return crypto.createHmac('sha256', k).update(`${id}:${hash}`).digest('hex');
}

const file = (id) => path.join(P.approvals, `${id}.json`);

export function writeApproval(id, hash, by) {
  const k = key();
  if (!k) throw new Error('No approval key on this machine. Run `cc init` as yourself (not as an agent).');
  const rec = { id, hash, by, at: new Date().toISOString(), sig: sign(id, hash, k) };
  fs.mkdirSync(P.approvals, { recursive: true });
  fs.writeFileSync(file(id), JSON.stringify(rec, null, 2) + '\n');
  return rec;
}

export function readApproval(id) {
  try { return JSON.parse(fs.readFileSync(file(id), 'utf8')); } catch { return null; }
}

// valid: signed with our key AND matches the task as it is now.
export function checkApproval(id, currentHash) {
  const rec = readApproval(id);
  if (!rec) return { approved: false, reason: 'not approved' };
  if (rec.hash !== currentHash) return { approved: false, reason: 'changed since approval', rec };
  const k = key();
  // No key (e.g. the planner's MCP process): show the hash match for display only.
  // The dispatcher always runs with the key and only acts on verified approvals.
  if (!k) return { approved: true, verified: false, rec };
  const expected = sign(id, rec.hash, k);
  const ok = rec.sig.length === expected.length
    && crypto.timingSafeEqual(Buffer.from(rec.sig), Buffer.from(expected));
  return ok ? { approved: true, verified: true, rec } : { approved: false, reason: 'bad signature', rec };
}

export function revokeApproval(id) {
  try { fs.unlinkSync(file(id)); } catch { /* none */ }
}
