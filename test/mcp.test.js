import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { sandbox } from './helpers.js';

const root = sandbox();
const serverPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/mcp/server.js');

async function connect() {
  // The planner's MCP process gets NO approval secret.
  const env = { ...process.env, CC_ROOT: root, CC_APPROVAL_KEY_FILE: path.join(root, 'no-key') };
  delete env.CC_APPROVAL_SECRET;
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverPath], env }));
  return client;
}

const text = (r) => JSON.parse(r.content[0].text);

test('planner can list, propose and revise, but has no approve tool', async () => {
  const c = await connect();
  const { tools } = await c.listTools();
  const names = tools.map((t) => t.name);
  assert.ok(names.includes('propose_tasks'));
  assert.ok(!names.some((n) => /approve|run|merge|deploy|dispatch/.test(n)), names.join(','));

  const projects = text(await c.callTool({ name: 'list_projects', arguments: {} }));
  assert.equal(projects.length, 9);

  const res = text(await c.callTool({ name: 'propose_tasks', arguments: { tasks: [
    { project: 'pulse-support-360', title: 'Write README quickstart', type: 'boilerplate', body: 'Short.', acceptance: ['README has a 5-step quickstart'] },
    { project: 'mcm-ecommerce', title: 'Generate tests for cart service', type: 'test', body: 'x', acceptance: ['tests pass'], worker: 'opencode-free' },
  ] } }));
  assert.equal(res.created.length, 1);
  assert.equal(res.created[0].worker, 'opencode-free');
  assert.equal(res.created[0].status, 'proposed');
  assert.match(res.errors[0], /not allowed on client/);
  await c.close();
});
