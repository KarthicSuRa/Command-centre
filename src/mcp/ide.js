#!/usr/bin/env node
// cc-ide: the Command Centre's queue for ONE Antigravity IDE window.
// Started by the IDE (MCP), fixed to one Google account: `node src/cli.js mcp-ide B`.
// Three tools only. It can't plan, approve, or see other accounts' tasks.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { ideQueue, claimNext, report, ideWorkerFor } from '../dispatcher/ide.js';
import { listTasks } from '../lib/tasks.js';

const account = String(process.argv[2] || process.env.CC_IDE_ACCOUNT || '').toUpperCase();
const pi = process.argv.indexOf('--project');
const project = pi > 0 ? process.argv[pi + 1] : null; // set per workspace: only this project's tasks
if (!ideWorkerFor(account)) {
  console.error(`No IDE worker for account "${account}". Use A, B or C (see config/workers.yaml).`);
  process.exit(1);
}

const server = new McpServer({ name: `command-centre-${account.toLowerCase()}`, version: '0.1.0' });
const ok = (obj) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] });
const fail = (msg) => ({ isError: true, content: [{ type: 'text', text: msg }] });
const guard = (fn) => async (a) => { try { return await fn(a); } catch (e) { return fail(e.message); } };

server.registerTool('next_task', {
  description: `Get your next approved Command Centre task (Google account ${account}). Follow its instructions exactly, then call report_done. Call again after each report until it says the queue is empty.`,
  inputSchema: {},
}, guard(async () => {
  const t = claimNext(account, project);
  if (!t) {
    const waiting = listTasks({ status: 'proposed' }).filter((x) => x.worker === ideWorkerFor(account) && (!project || x.project === project)).length;
    return ok(`Queue for ${project ? `${project} (account ${account})` : `account ${account}`} is empty.${waiting ? ` ${waiting} task(s) are waiting for Karthic's approval on the dashboard.` : ''} Stop here.`);
  }
  return ok(`Task ${t.id}: ${t.title}\nProject: ${t.project}${t.attempt > 1 ? ` (fix attempt ${t.attempt})` : ''}\n\n${t.instructions}`);
}));

server.registerTool('report_done', {
  description: 'Report a task finished (after committing on its cc/Tn branch) or blocked (with your question). The Command Centre then runs checks and a review.',
  inputSchema: {
    id: z.string().describe('task id, e.g. T12'),
    status: z.enum(['done', 'blocked']).default('done'),
    summary: z.string().describe('what you changed and how each acceptance criterion is met'),
    question: z.string().optional().describe('only when blocked: what you need from Karthic'),
  },
}, guard(async ({ id, status, summary, question }) => {
  report(account, id, { status, summary, question }, project);
  return ok(status === 'blocked' ? `${id} marked as needing Karthic's input.` : `${id} reported. Checks and review run now; you'll get it back if a fix is needed. Call next_task for the next one.`);
}));

server.registerTool('my_queue', {
  description: `List tasks waiting for this window (account ${account}).`,
  inputSchema: {},
}, guard(async () => ok(ideQueue(account, project).map((t) => ({ id: t.id, title: t.title, project: t.project, state: t.run.reported ? 'being checked' : t.run.claimed ? 'in progress' : 'waiting', attempt: t.run.attempts })))));

await server.connect(new StdioServerTransport());
