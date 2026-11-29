// Getting a hint to Opus: always write it to inbox/, and in headless mode also
// start a one-shot `claude -p` planning run that can only use the cc MCP tools.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { P } from './paths.js';
import { config } from './config.js';
import { emit } from './events.js';

export function writeInbox(text, source = 'telegram') {
  fs.mkdirSync(P.inbox, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = `${stamp}-${source}.md`;
  fs.writeFileSync(path.join(P.inbox, file), `${text.trim()}\n`);
  emit('inbox_added', { file, source, text: text.slice(0, 200) });
  return file;
}

export const PLANNER_PROMPT = `Follow the planner instructions above. Read the inbox with read_inbox, then for each item:
check get_capacity and the project card, ask at most two questions via the note tool only if the
answer would change the plan, otherwise propose small tasks with propose_tasks (or revise_task for
"Revise Tn" items). Archive each inbox item with archive_inbox once its tasks are proposed.
Never claim anything is approved: the human approves.`;

export function triggerPlanner() {
  const cfg = config();
  if ((cfg.planner?.mode || 'interactive') !== 'headless') return { started: false, reason: 'interactive mode' };
  const dir = path.join(P.runs, 'planner');
  fs.mkdirSync(dir, { recursive: true });
  const log = fs.openSync(path.join(dir, `${Date.now()}.log`), 'a');
  const env = { ...process.env };
  for (const k of ['CC_APPROVAL_SECRET', 'CC_APPROVAL_KEY_FILE', 'TELEGRAM_BOT_TOKEN', 'CC_WEB_TOKEN']) delete env[k];
  const bin = process.env.CC_PLANNER_BIN || 'claude';
  // Inline the planner skill so the one-shot run needs nothing but the cc MCP tools.
  let skill = '';
  try { skill = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '.claude', 'skills', 'planner', 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\n/, ''); } catch { /* optional */ }
  const args = ['-p', `${skill}\n\n${PLANNER_PROMPT}`, '--model', cfg.planner?.model || 'opus',
    '--mcp-config', path.join(P.root, '.mcp.json'), '--allowedTools', 'mcp__cc'];
  try {
    const child = spawn(bin, args, { cwd: P.root, env, stdio: ['ignore', log, log], detached: true });
    child.on('error', (e) => emit('planner_note', { text: `Planner could not start (${e.message}). Open the planner session instead.` }));
    child.unref();
    emit('planner_started', {});
    return { started: true };
  } catch (e) {
    return { started: false, reason: e.message };
  }
}
