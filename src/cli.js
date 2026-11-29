#!/usr/bin/env node
// cc: one entry point.
//   cc init                      first-time setup (approval key, folders, .mcp.json)
//   cc up                        dispatcher + dashboard
//   cc dispatch | web | mcp      run one part
//   cc <anything else>           same command words as the dashboard: go 12, status, plan: ...
import fs from 'node:fs';
import path from 'node:path';
import { P } from './lib/paths.js';
import { ensureKey, KEY_FILE } from './lib/approval.js';

const [, , rawCmd, ...rest] = process.argv;
// "up." or "Up," still count as the command word.
const KNOWN = ["init", "up", "setup", "demo", "mcp", "mcp-ide", "dispatch", "web"];
const cmd = rawCmd && KNOWN.includes(rawCmd.toLowerCase().replace(/[.,;:!]+$/, "")) ? rawCmd.toLowerCase().replace(/[.,;:!]+$/, "") : rawCmd;

function init() {
  for (const d of ['tasks', 'approvals', 'inbox/archive', 'events', 'ledger', 'kb', 'runs']) {
    fs.mkdirSync(path.join(P.root, d), { recursive: true });
  }
  ensureKey();
  const mcp = { mcpServers: { cc: { command: 'node', args: [path.join(P.root, 'src', 'mcp', 'server.js')] } } };
  fs.writeFileSync(path.join(P.root, '.mcp.json'), JSON.stringify(mcp, null, 2) + '\n');
  console.log(`Ready.
  Approval key: ${process.env.CC_APPROVAL_SECRET ? 'from CC_APPROVAL_SECRET' : KEY_FILE} (keep it away from agents)
  MCP config:   .mcp.json (Claude Code picks it up in this folder)
Next:
  1. Fill in repo paths and Google accounts in projects/*.md
  2. Set weekly reset days in config/pools.yaml
  3. cc up     then open http://127.0.0.1:7878`);
}

const { loadEnv } = await import('./lib/dotenv.js');
const envReport = loadEnv(P.root);
for (const w of envReport.warnings) console.log(`[env] ${w}`);

switch (cmd) {
  case 'init': init(); break;
  case 'setup': {
    if (rest[0] !== 'claude-statusline') { console.log('Usage: cc setup claude-statusline'); break; }
    const { setupStatusline } = await import('./lib/accounts.js');
    try { console.log(setupStatusline().message); } catch (e) { console.log(e.message); }
    break;
  }
  case 'demo': {
    const { seedDemo, clearDemo } = await import('./lib/demo.js');
    if (rest[0] === 'clear') console.log(`Removed ${clearDemo()} sample tasks.`);
    else console.log(`Added ${seedDemo()} sample tasks. They are never run. Remove them with: node src/cli.js demo clear`);
    break;
  }
  case 'mcp': await import('./mcp/server.js'); break;
  case 'mcp-ide': process.argv.splice(2, 1); await import('./mcp/ide.js'); break;
  case 'dispatch': (await import('./dispatcher/index.js')).loop(); break;
  case 'web': (await import('./web/server.js')).startWeb(); break;
  case 'up': {
    (await import('./web/server.js')).startWeb();
    (await import('./dispatcher/index.js')).loop();
    break;
  }
  case undefined: case '-h': case '--help':
    console.log('Usage: cc init | up | setup claude-statusline | demo [clear] | dispatch | web | mcp | <command words, e.g. "status", "go 12", "plan: ...">');
    break;
  default: {
    const { handle } = await import('./bot/commands.js');
    const r = handle([cmd, ...rest].join(' '), 'cli');
    console.log(r.text);
  }
}
