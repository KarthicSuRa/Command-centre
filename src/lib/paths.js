import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// CC_ROOT lets tests (and a second checkout) point at another data directory.
export const ROOT = process.env.CC_ROOT || path.resolve(here, '..', '..');

export const P = {
  root: ROOT,
  config: path.join(ROOT, 'config'),
  projects: path.join(ROOT, 'projects'),
  tasks: path.join(ROOT, 'tasks'),
  approvals: path.join(ROOT, 'approvals'),
  inbox: path.join(ROOT, 'inbox'),
  events: path.join(ROOT, 'events'),
  ledger: path.join(ROOT, 'ledger'),
  kb: path.join(ROOT, 'kb'),
  runs: path.join(ROOT, 'runs'),
  worktrees: process.env.CC_WORKTREES || path.join(ROOT, 'worktrees'),
};

export function expandHome(p) {
  if (!p) return p;
  return p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
}
