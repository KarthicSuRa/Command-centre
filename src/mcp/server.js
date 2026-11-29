#!/usr/bin/env node
// cc-mcp: the planner's window into the Command Centre.
// It can read everything and PROPOSE tasks. It has no tool that approves, runs,
// merges or deploys: those stay with you (bot, dashboard, cli).
import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { P } from '../lib/paths.js';
import { config } from '../lib/config.js';
import { listProjects, getProject } from '../lib/projects.js';
import { listTasks, readTask, proposeTask, reviseTask, TYPES } from '../lib/tasks.js';
import { capacity } from '../lib/ledger.js';
import { emit } from '../lib/events.js';

const server = new McpServer({ name: 'cc', version: '0.1.0' });

const ok = (obj) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] });
const fail = (msg) => ({ isError: true, content: [{ type: 'text', text: msg }] });
const guard = (fn) => async (args) => { try { return await fn(args); } catch (e) { return fail(e.message); } };

// Compact views keep the planner's context small.
const brief = (t) => ({
  id: t.id, title: t.title, project: t.project, type: t.type, worker: t.worker,
  status: t.effective_status, depends_on: t.depends_on, risk: t.risk,
});

server.registerTool('list_projects', {
  description: 'All projects with status, priority, data class and default worker. Start here.',
  inputSchema: {},
}, guard(async () => ok(listProjects().map(({ notes, ...p }) => p))));

server.registerTool('get_project', {
  description: 'One project card including its planner notes.',
  inputSchema: { slug: z.string() },
}, guard(async ({ slug }) => {
  const p = getProject(slug);
  return p ? ok(p) : fail(`No project "${slug}".`);
}));

server.registerTool('list_tasks', {
  description: 'Tasks, newest last. Filter by status (proposed, approved, running, review, needs_input, done, failed, dropped) and/or project.',
  inputSchema: { status: z.string().optional(), project: z.string().optional() },
}, guard(async (f) => ok(listTasks(f).map(brief))));

server.registerTool('get_task', {
  description: 'Full task: spec, acceptance criteria, budget, run result.',
  inputSchema: { id: z.string() },
}, guard(async ({ id }) => {
  const t = readTask(id);
  return t ? ok(t) : fail(`No task ${id}.`);
}));

const taskShape = {
  project: z.string().describe('project slug from list_projects'),
  title: z.string().describe('imperative, specific: "Add retry to SOM order export"'),
  type: z.enum(TYPES),
  body: z.string().describe('context for the worker: files, approach, constraints. Self-contained: the worker sees only this.'),
  acceptance: z.array(z.string()).min(1).describe('checkable criteria; the run is judged on these'),
  worker: z.string().optional().describe('override the routing default; must be allowed for the project data class'),
  model: z.string().optional(),
  priority: z.number().int().min(1).max(3).optional(),
  risk: z.enum(['low', 'medium', 'high']).optional(),
  budget: z.object({ turns: z.number().int().positive(), minutes: z.number().int().positive() }).partial().optional(),
  depends_on: z.array(z.string()).optional().describe('task ids that must be done first'),
};

server.registerTool('propose_tasks', {
  description: 'Create one or more tasks in status "proposed". Nothing runs until the human approves. '
    + 'Keep each task to one worker session. Use depends_on to form a graph.',
  inputSchema: { tasks: z.array(z.object(taskShape)).min(1).max(12) },
}, guard(async ({ tasks }) => {
  const created = [];
  const errors = [];
  for (const [i, t] of tasks.entries()) {
    try { created.push(brief(proposeTask(t))); } catch (e) { errors.push(`task ${i + 1}: ${e.message}`); }
  }
  return ok({ created, errors, next: 'Tell the human the task ids and wait for approval.' });
}));

server.registerTool('revise_task', {
  description: 'Change a proposed, failed or needs_input task. Any approval is voided and the human must approve again.',
  inputSchema: { id: z.string(), changes: z.object(taskShape).partial() },
}, guard(async ({ id, changes }) => ok(brief(reviseTask(id, changes)))));

server.registerTool('get_capacity', {
  description: 'Each pool: % used (if reported), next reset, runs this period, ready/proposed queue, burn_down flag. '
    + 'Prefer pools with burn_down=true when choosing workers.',
  inputSchema: {},
}, guard(async () => ok(capacity())));

server.registerTool('get_routing', {
  description: 'Default worker per task type, and which data classes each worker may touch.',
  inputSchema: {},
}, guard(async () => {
  const c = config();
  return ok({
    routing: c.routing,
    workers: Object.fromEntries(Object.entries(c.workers).map(([k, w]) => [k, { pool: w.pool, data_classes: w.data_classes }])),
    budgets: c.budgets,
  });
}));

server.registerTool('read_inbox', {
  description: 'Unprocessed requests from the human (Telegram, dashboard, files).',
  inputSchema: {},
}, guard(async () => {
  const files = fs.existsSync(P.inbox) ? fs.readdirSync(P.inbox).filter((f) => f.endsWith('.md')).sort() : [];
  return ok(files.map((f) => ({ file: f, text: fs.readFileSync(path.join(P.inbox, f), 'utf8').trim() })));
}));

server.registerTool('archive_inbox', {
  description: 'Mark an inbox item handled once its tasks are proposed.',
  inputSchema: { file: z.string(), task_ids: z.array(z.string()).optional() },
}, guard(async ({ file, task_ids }) => {
  if (!/^[\w.-]+\.md$/.test(file)) return fail('bad file name');
  const from = path.join(P.inbox, file);
  if (!fs.existsSync(from)) return fail(`No inbox item ${file}.`);
  fs.mkdirSync(path.join(P.inbox, 'archive'), { recursive: true });
  fs.renameSync(from, path.join(P.inbox, 'archive', file));
  emit('inbox_planned', { file, tasks: task_ids || [] });
  return ok(`archived ${file}`);
}));

server.registerTool('search_kb', {
  description: 'Search the knowledge base (past research, solved incidents) before researching again.',
  inputSchema: { query: z.string().min(2) },
}, guard(async ({ query }) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.(md|txt)$/.test(f.name)) {
        const text = fs.readFileSync(p, 'utf8');
        const low = text.toLowerCase();
        const score = words.filter((w) => low.includes(w)).length;
        if (score) hits.push({ file: path.relative(P.kb, p), score, preview: text.slice(0, 400) });
      }
    }
  };
  walk(P.kb);
  return ok(hits.sort((a, b) => b.score - a.score).slice(0, 8));
}));

server.registerTool('note', {
  description: 'Message the human (shows in Telegram and on the dashboard), e.g. a clarifying question.',
  inputSchema: { text: z.string().max(800), task: z.string().optional() },
}, guard(async ({ text, task }) => { emit('planner_note', { text, task }); return ok('sent'); }));

await server.connect(new StdioServerTransport());
