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
import { recent } from '../lib/events.js';
import { handle } from '../bot/commands.js';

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

export function state() {
  const tasks = listTasks().map((t) => ({
    id: t.id, title: t.title, project: t.project, type: t.type, worker: t.worker, pool: t.pool,
    status: t.effective_status, risk: t.risk, needs_second_yes: t.needs_second_yes, destructive: t.destructive,
    depends_on: t.depends_on, acceptance: t.acceptance, budget: t.budget, note: t.note,
    approval_note: t.approval_note, run: t.run, body: (t.body || '').slice(0, 4000), created: t.created, updated: t.updated, priority: t.priority,
  }));
  return {
    now: new Date().toISOString(),
    paused: !!readState().paused,
    owner: config().web?.owner || '',
    planner_mode: config().planner?.mode || 'interactive',
    projects: listProjects().map(({ notes, ...p }) => p),
    tasks,
    capacity: capacity(),
    events: recent(60).reverse(),
    inbox: fs.existsSync(P.inbox) ? fs.readdirSync(P.inbox).filter((f) => f.endsWith('.md')).length : 0,
  };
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
        if (req.method === 'POST' && url.pathname === '/api/command') {
          const { text } = await readBody(req);
          if (!text || typeof text !== 'string') return json(res, 400, { error: 'text required' });
          return json(res, 200, handle(text, 'dashboard'));
        }
        let m;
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
        return json(res, 500, { error: e.message });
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
