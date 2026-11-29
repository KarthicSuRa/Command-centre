// Account sign-in from the dashboard, without typing commands.
//
// "Connect" opens the vendor's own sign-in in a new window on the machine running the
// Command Centre. The official program (claude / agy) does the whole browser flow itself and
// keeps the login in its own store. This code never sees, reads, copies or relays a token:
// it only starts the program and later asks it yes/no questions.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'cross-spawn';
import { config } from './config.js';
import { expandHome } from './paths.js';
import { readAll } from './events.js';
import { fileURLToPath } from 'node:url';

const REPORTER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'reporters', 'claude-statusline.js');

export class AccountError extends Error {}

// What can be connected: Claude, plus every worker with its own profile folder (Google accounts).
export function targets() {
  const cfg = config();
  const list = [{ id: 'claude', label: 'Claude', bin: 'claude', args: ['auth', 'login'] }];
  for (const [name, w] of Object.entries(cfg.workers)) {
    if (!w.home || !w.command?.[0]) continue;
    list.push({ id: name, label: cfg.pools[w.pool]?.label || name, bin: w.command[0], args: [], home: expandHome(w.home) });
  }
  return list;
}

function envFor(t) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/TOKEN|SECRET|KEY|PASSWORD/i.test(k)) delete env[k]; // nothing of ours leaks in
  if (t.home) {
    fs.mkdirSync(t.home, { recursive: true });
    env.HOME = t.home;
    if (process.platform === 'win32') { env.USERPROFILE = t.home; env.APPDATA = path.join(t.home, 'AppData', 'Roaming'); }
  }
  return env;
}

const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

// Open the official sign-in in a visible window on this machine.
export function connect(id) {
  const t = targets().find((x) => x.id === id);
  if (!t) throw new AccountError(`Nothing called "${id}" to connect.`);
  const env = envFor(t);
  const title = `Sign in: ${t.label}`;
  let child;
  if (process.platform === 'win32') {
    // `start` opens a new console; the env (profile folder) is inherited by it.
    child = spawn('cmd.exe', ['/d', '/c', 'start', `"${title}"`, 'cmd.exe', '/k', [t.bin, ...t.args].join(' ')], { env, detached: true, stdio: 'ignore', windowsVerbatimArguments: true });
  } else if (process.platform === 'darwin') {
    const line = `${t.home ? `HOME=${q(t.home)} ` : ''}${[t.bin, ...t.args].join(' ')}`;
    child = spawn('osascript', ['-e', `tell application "Terminal" to do script ${JSON.stringify(line)}`, '-e', 'tell application "Terminal" to activate'], { detached: true, stdio: 'ignore' });
  } else {
    if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) throw new AccountError('This machine has no screen to open a sign-in window on. Sign in once over SSH with the command shown, then use Check sign-in here.');
    const term = ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xterm'].find((b) => !spawnSync('which', [b]).status);
    if (!term) throw new AccountError('No terminal app found to open the sign-in in.');
    child = spawn(term, term === 'gnome-terminal' ? ['--', t.bin, ...t.args] : ['-e', [t.bin, ...t.args].join(' ')], { env, detached: true, stdio: 'ignore' });
  }
  child.on('error', () => {});
  child.unref();
  return { ok: true, message: t.id === 'claude'
    ? 'A sign-in window opened on this computer. Finish signing in to Claude in your browser, then press Check sign-in.'
    : `A window opened on this computer. Antigravity will open Google sign-in in your browser: choose the Google account for ${t.label}. When it says you're signed in, type /quit there, then press Check sign-in.` };
}

// Signed in? Only yes / no / not sure, plus when it last worked. Never token contents.
export function status() {
  const runs = readAll().filter((e) => e.type === 'run_usage' || e.type === 'run_finished');
  const lastOk = (pred) => runs.filter(pred).filter((e) => e.type === 'run_usage' || e.status === 'done' || e.status === 'review').at(-1)?.ts || null;
  return targets().map((t) => {
    if (t.id === 'claude') {
      const r = spawnSync('claude', ['auth', 'status'], { encoding: 'utf8', timeout: 10000, env: envFor(t) });
      let signed = null;
      if (r.error?.code === 'ENOENT') return { id: t.id, signed_in: false, detail: 'Claude Code is not installed on this machine.' };
      if (!r.error) {
        try { const j = JSON.parse(r.stdout); signed = !!(j.loggedIn ?? j.logged_in ?? j.authenticated); } catch { signed = r.status === 0 ? true : r.status === 1 ? false : null; }
      }
      return { id: t.id, signed_in: signed, last_ok: lastOk((e) => String(e.pool || '').startsWith('claude')) };
    }
    const used = fs.existsSync(t.home) && fs.readdirSync(t.home).length > 0;
    const ok = lastOk((e) => e.worker === t.id || e.pool === config().workers[t.id]?.pool);
    // agy has no status command; a profile folder with files plus a successful run is our evidence.
    return { id: t.id, signed_in: ok ? true : used ? null : false, last_ok: ok, detail: ok ? null : used ? 'Signed in once; confirmed after its first run.' : null };
  });
}

// Same as `cc setup claude-statusline`: point Claude Code's official status line at our reporter.
export function setupStatusline() {
  const dir = path.join(os.homedir(), '.claude');
  const file = path.join(dir, 'settings.json');
  const command = `node "${path.resolve(REPORTER)}"`;
  let cur = {};
  if (fs.existsSync(file)) {
    try { cur = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { throw new AccountError(`Couldn't read ${file}. Add "statusLine": { "type": "command", "command": ${JSON.stringify(command)} } to it yourself.`); }
  }
  if (cur.statusLine && !String(cur.statusLine.command || '').includes('claude-statusline.js')) {
    throw new AccountError(`You already have your own Claude status line, so I left it alone. To feed the dashboard too, have it also pipe its input to: ${command}`);
  }
  fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`);
  cur.statusLine = { type: 'command', command };
  fs.writeFileSync(file, JSON.stringify(cur, null, 2) + '\n');
  return { ok: true, message: 'Live usage is on. It updates the next time you use Claude Code.' };
}
