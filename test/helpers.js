// Each test file gets its own throwaway data root with the real config + projects.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-test-'));
  fs.cpSync(path.join(repo, 'config'), path.join(root, 'config'), { recursive: true });
  fs.cpSync(path.join(repo, 'projects'), path.join(root, 'projects'), { recursive: true });
  for (const d of ['tasks', 'approvals', 'inbox/archive', 'events', 'ledger', 'kb', 'runs']) {
    fs.mkdirSync(path.join(root, d), { recursive: true });
  }
  process.env.CC_ROOT = root;
  process.env.CC_APPROVAL_SECRET = 'test-secret';
  process.env.CC_WORKTREES = path.join(root, 'worktrees');
  return root;
}
