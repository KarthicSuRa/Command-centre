// Dashboard server: JSON API + static PWA. Binds to localhost by default;
// reach it from your phone with `tailscale serve --bg 7878`.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { P } from '../lib/paths.js';
import { config } from '../lib/config.js';
import { listProjects } from '../lib/projects.js';
import { listTasks, readTask } from '../lib/tasks.js';
import { capacity, readState } from '../lib/ledger.js';
import { recent, readAll, after } from '../lib/events.js';
import { handle } from '../bot/commands.js';
import { spawnSync } from 'cross-spawn';
import { readConfigForUi, updatePool, updateProject, createProject, updateSettings, updateWorkerModel, ConfigError } from '../lib/configedit.js';
import { expandHome } from '../lib/paths.js';
import { resolveBin } from '../lib/bins.js';
import { connectProject, ideStatus } from '../dispatcher/ide.js';
import * as OC from '../lib/opencode.js';
import { doctor } from '../bot/doctor.js';
import { loadEnv } from '../lib/dotenv.js';
import { TaskError } from '../lib/tasks.js';
import { connect, status as signInStatus, setupStatusline, AccountError } from '../lib/accounts.js';

// Is each CLI installed on this machine? Runs only `<tool> --version`: no prompts, no quota used.
function checkTools() {
  const cfg = config();
  const bins = [...new Set(Object.values(cfg.workers).map((w) => w.command?.[0]).filter(Boolean))];
  const tools = bins.map((bin) => {
    const r = spawnSync(resolveBin(bin), ['--version'], { encoding: 'utf8', timeout: 8000 });
    if (r.error) return { bin, found: false, error: r.error.code === 'ENOENT' ? 'not installed or not on PATH' : r.error.message };
    return { bin, found: r.status === 0, version: (r.stdout || r.stderr || '').trim().split('\n')[0].slice(0, 80) };
  });
  const profiles = Object.entries(cfg.workers).filter(([, w]) => w.home).map(([name, w]) => {
    const dir = expandHome(w.home);
    const exists = fs.existsSync(dir);
    return { worker: name, dir, exists, used: exists && fs.readdirSync(dir).length > 0 };
  });
  return { tools, profiles };
}

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const TOKEN = process.env.CC_WEB_TOKEN || '';

function authorised(req) {
  if (!TOKEN) return true;
  const hdr = req.headers.authorization || '';
  const cookie = /(?:^|;\s*)cc_token=([^;]+)/.exec(req.headers.cookie || '')?.[1] || '';
  const given = hdr.startsWith('Bearer ') ? hdr.slice(7) : decodeURIComponent(cookie);
  return given.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(TOKEN));
}

function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (d) => { b += d; if (b.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
  });
}

// Efficiency numbers, all derived from the event log.
export function metrics() {
  const cfg = config();
  const evs = readAll();
  const month = new Date().toISOString().slice(0, 7);
  const finished = evs.filter((e) => e.type === 'run_finished' && e.status);
  const verdicts = evs.filter((e) => e.type === 'review_verdict');
  const usage = evs.filter((e) => e.type === 'run_usage' && e.ts.startsWith(month));
  const sum = (xs, k) => xs.reduce((a, x) => a + (Number(x[k]) || 0), 0);
  const byRole = {};
  for (const u of usage) {
    const k = u.role === 'worker' ? (u.worker || 'worker') : u.role;
    byRole[k] = byRole[k] || { cost_usd: 0, runs: 0 };
    byRole[k].cost_usd += Number(u.cost_usd) || 0; byRole[k].runs += 1;
  }
  const passedFirst = finished.filter((e) => e.status === 'review' && e.attempts === 1).length;
  const autoFixed = finished.filter((e) => e.status === 'review' && e.attempts > 1).length;
  return {
    runs: finished.length,
    first_try_pct: finished.length ? Math.round((passedFirst / finished.length) * 100) : null,
    auto_fixed: autoFixed,
    failed: finished.filter((e) => e.status === 'failed').length,
    needs_input: finished.filter((e) => e.status === 'needs_input').length,
    avg_minutes: finished.length ? Math.round((sum(finished, 'minutes') / finished.length) * 10) / 10 : null,
    reviews: verdicts.length,
    review_pass_pct: verdicts.length ? Math.round((verdicts.filter((v) => v.verdict === 'PASS').length / verdicts.length) * 100) : null,
    month_cost_usd: Math.round(sum(usage, 'cost_usd') * 100) / 100,
    month_tokens: sum(usage, 'input_tokens') + sum(usage, 'output_tokens'),
    cost_by_role: byRole,
  };
}

// Latest pipeline stage per task (working, checking, reviewing, fixing, triaging).
function stages() {
  const out = {};
  for (const e of readAll()) if (e.type === 'stage') out[e.task] = { stage: e.stage, attempt: e.attempt, since: e.ts };
  return out;
}

export function state() {
  const st = stages();
  const tasks = listTasks().map((t) => ({
    stage: t.status === 'running' ? st[t.id] || { stage: 'working', since: t.run?.started } : undefined,
    id: t.id, title: t.title, project: t.project, type: t.type, worker: t.worker, pool: t.pool,
    status: t.effective_status, risk: t.risk, needs_second_yes: t.needs_second_yes, destructive: t.destructive,
    depends_on: t.depends_on, acceptance: t.acceptance, budget: t.budget, note: t.note,
    approval_note: t.approval_note, run: t.run, routing: t.routing, body: (t.body || '').slice(0, 4000), created: t.created, updated: t.updated, priority: t.priority,
  }));
  return {
    now: new Date().toISOString(),
    paused: !!readState().paused,
    owner: config().web?.owner || '',
    planner_mode: config().planner?.mode || 'interactive',
    projects: listProjects().map(({ notes, ...p }) => p),
    tasks,
    capacity: capacity(),
    events: recent(80).reverse(),
    metrics: metrics(),
    inbox: fs.existsSync(P.inbox) ? fs.readdirSync(P.inbox).filter((f) => f.endsWith('.md')).length : 0,
  };
}

// Server-sent events: new events as they happen, plus live log lines of running tasks.
function stream(req, res) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  res.write('retry: 3000\n\n');
  let cursor = after(0).next;
  const offsets = new Map(); // log file -> bytes already sent
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  send('hello', { at: new Date().toISOString() });
  const tick = () => {
    try {
      const { events, next } = after(cursor);
      cursor = next;
      for (const e of events) send('ev', e);
      for (const t of listTasks({ status: 'running' })) {
        if (!t.run?.log) continue;
        const f = path.join(P.root, t.run.log);
        if (!fs.existsSync(f)) continue;
        const size = fs.statSync(f).size;
        const from = offsets.has(f) ? offsets.get(f) : Math.max(0, size - 4000);
        if (size > from) {
          const fd = fs.openSync(f, 'r');
          const buf = Buffer.alloc(Math.min(size - from, 64000));
          fs.readSync(fd, buf, 0, buf.length, from);
          fs.closeSync(fd);
          offsets.set(f, from + buf.length);
          send('log', { task: t.id, text: buf.toString('utf8') });
        }
      }
    } catch (e) { send('error', { message: e.message }); }
  };
  const iv = setInterval(tick, 1000);
  const ka = setInterval(() => res.write(': keep-alive\n\n'), 15000);
  req.on('close', () => { clearInterval(iv); clearInterval(ka); });
}

export function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    // One-time login link: /?token=... sets a cookie so the phone PWA stays signed in.
    if (TOKEN && url.searchParams.get('token') === TOKEN) {
      res.writeHead(302, { 'set-cookie': `cc_token=${encodeURIComponent(TOKEN)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`, location: '/' });
      return res.end();
    }
    if (url.pathname.startsWith('/api/')) {
      if (!authorised(req)) return json(res, 401, { error: 'unauthorised' });
      try {
        if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, state());
        if (req.method === 'GET' && url.pathname === '/api/stream') return stream(req, res);
        if (req.method === 'POST' && url.pathname === '/api/command') {
          const { text } = await readBody(req);
          if (!text || typeof text !== 'string') return json(res, 400, { error: 'text required' });
          return json(res, 200, handle(text, 'dashboard'));
        }
        let m;
        if (req.method === 'GET' && url.pathname === '/api/config') return json(res, 200, readConfigForUi());
        if (req.method === 'POST' && url.pathname === '/api/config/check-tools') return json(res, 200, checkTools());
        if (req.method === 'POST' && url.pathname === '/api/telegram/test') {
          const lines = []; const ok = await doctor(loadEnv(P.root), P.root, (l) => lines.push(l));
          const running = !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_OWNER_ID);
          if (ok && !running) lines.push('The bot is not running in this window yet: restart the Command Centre.');
          return json(res, 200, { ok, lines });
        }
        if (req.method === 'GET' && url.pathname === '/api/opencode') return json(res, 200, OC.status());
        if (req.method === 'POST' && url.pathname === '/api/opencode/install') return json(res, 200, OC.install());
        if (req.method === 'PUT' && url.pathname === '/api/opencode/model') { const b = await readBody(req); updateWorkerModel('opencode-free', b.model); return json(res, 200, { ok: true, model: b.model }); }
        if (req.method === 'POST' && url.pathname === '/api/opencode/try') { const b = await readBody(req); return json(res, 200, await OC.tryModel(String(b.model || config().workers['opencode-free']?.model))); }
        if (req.method === 'GET' && url.pathname === '/api/ide') return json(res, 200, { windows: ideStatus() });
        if (req.method === 'POST' && (m = /^\/api\/ide\/connect\/([a-z0-9-]+)$/.exec(url.pathname))) return json(res, 200, connectProject(m[1], path.resolve(PUBLIC, '..', '..', 'cli.js')));
        if (req.method === 'GET' && url.pathname === '/api/accounts') return json(res, 200, { accounts: signInStatus() });
        if (req.method === 'POST' && (m = /^\/api\/accounts\/([\w-]+)\/connect$/.exec(url.pathname))) return json(res, 200, connect(m[1]));
        if (req.method === 'POST' && url.pathname === '/api/setup/statusline') {
          const body = await readBody(req).catch(() => ({}));
          try { return json(res, 200, setupStatusline({ keepMine: !!body?.keep_mine })); } catch (e) { if (e.code === 'HAS_OWN') return json(res, 409, { error: e.message, code: 'HAS_OWN' }); throw e; }
        }
        if (req.method === 'PUT' && (m = /^\/api\/config\/pool\/([\w-]+)$/.exec(url.pathname))) return json(res, 200, { ok: true, pool: updatePool(m[1], await readBody(req)) });
        if (req.method === 'PUT' && (m = /^\/api\/config\/project\/([a-z0-9-]+)$/.exec(url.pathname))) return json(res, 200, { ok: true, project: updateProject(m[1], await readBody(req)) });
        if (req.method === 'POST' && url.pathname === '/api/config/project') return json(res, 200, { ok: true, project: createProject(await readBody(req)) });
        if (req.method === 'PUT' && url.pathname === '/api/config/settings') return json(res, 200, { ok: true, config: updateSettings(await readBody(req)) });
        if (req.method === 'POST' && (m = /^\/api\/tasks\/(T\d+)\/(go|yes|drop|accept|retry)$/.exec(url.pathname))) {
          return json(res, 200, handle(`${m[2]} ${m[1].slice(1)}`, 'dashboard'));
        }
        if (req.method === 'GET' && (m = /^\/api\/tasks\/(T\d+)\/log$/.exec(url.pathname))) {
          const t = readTask(m[1]);
          const f = t?.run?.log ? path.join(P.root, t.run.log) : null;
          const text = f && fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').slice(-200).join('\n') : '(no log yet)';
          return json(res, 200, { text });
        }
        return json(res, 404, { error: 'not found' });
      } catch (e) {
        return json(res, (e instanceof ConfigError || e instanceof AccountError || e instanceof TaskError || e instanceof OC.OpenCodeError) ? 400 : 500, { error: e.message });
      }
    }
    // Static files (the PWA shell is public; all data sits behind the API check).
    const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('not found');
    }
    // Always revalidate app files, so a `git pull` + restart shows up on the next reload.
    const fonts = path.extname(file) === '.woff2';
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': fonts ? 'public, max-age=31536000, immutable' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

export function startWeb() {
  const { host = '127.0.0.1', port = 7878 } = config().web || {};
  createServer().listen(port, host, () => console.log(`[web] http://${host}:${port}${TOKEN ? ' (token required)' : ''}`));
}
