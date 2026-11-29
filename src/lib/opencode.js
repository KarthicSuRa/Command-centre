// OpenCode, from Settings: installed?, which free models exist, pick one, try it.
// Only ever runs the official `opencode` CLI. Free models are for your own projects only
// (workers.yaml keeps opencode-free off client data whatever the model's policy).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'cross-spawn';
import { config } from './config.js';
import { resolveBin } from './bins.js';

export class OpenCodeError extends Error {}

// Data policy per free model, from opencode.ai/docs/zen (checked 29 Nov 2026). Models change often:
// anything not listed shows "check the docs".
const POLICY = {
  'deepseek-v4.1-flash-free': 'zero retention, not used for training',
  'hy4-flash-free': 'zero retention, not used for training',
  'beam-free': 'not used for training, kept 30 days',
  'big-pickle': 'may be used to improve the model',
  'tidepool-alpha-free': 'kept and used to improve the model',
  'seaglass-alpha-free': 'kept and used to improve the model',
  'iceman-free': 'kept and used to improve the model',
  'flint-40b-free': 'may be used to improve the model, kept 30 days',
  'nemotron-3.5-lightning-free': 'logged; trial use only',
  'nemotron-3.5-super-vl-free': 'logged; trial use only',
};
const isFree = (id) => /-free$/.test(id) || id.endsWith('/big-pickle');

export function status({ listModels = true } = {}) {
  const bin = resolveBin('opencode');
  const v = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 10000 });
  const installed = !v.error && v.status === 0;
  const current = config().workers['opencode-free']?.model || null;
  if (!installed) return { installed: false, current, models: [] };
  let models = [];
  if (listModels) {
    const r = spawnSync(bin, ['models', 'opencode'], { encoding: 'utf8', timeout: 30000 });
    models = (r.stdout || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => /^opencode\/[\w.\-]+$/.test(l)).filter(isFree)
      .map((id) => ({ id, policy: POLICY[id.replace(/^opencode\//, '')] || 'check opencode.ai/docs/zen' }));
  }
  return { installed: true, version: (v.stdout || '').trim().split('\n')[0], current, models };
}

// One-off test in an empty folder: costs nothing on a free model.
export function tryModel(model) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-opencode-'));
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(resolveBin('opencode'), ['run', '--model', model, 'Reply with exactly: OK'], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill(), 120000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, text: e.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0 && /\bOK\b/.test(out), text: out.trim().slice(-400) }); });
  });
}

// Install with npm in a visible window (npm comes with the Node.js this dashboard runs on).
export function install() {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  if (process.platform === 'win32') {
    const script = path.join(os.tmpdir(), 'cc-install-opencode.cmd');
    fs.writeFileSync(script, ['@echo off', 'echo Installing OpenCode (npm install -g opencode-ai)...', 'call npm install -g opencode-ai', 'opencode --version && echo. && echo Done. You can close this window.', ''].join('\r\n'));
    const c = spawn('cmd.exe', ['/d', '/c', 'start', '"Install OpenCode"', 'cmd.exe', '/k', `"${script}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true });
    c.on('error', () => {}); c.unref();
    return { ok: true, message: 'Installing OpenCode in a new window. When it says Done, press Check again here.' };
  }
  const r = spawnSync(npm, ['install', '-g', 'opencode-ai'], { encoding: 'utf8', timeout: 300000 });
  if (r.status !== 0) throw new OpenCodeError(`npm install failed: ${(r.stderr || r.error?.message || '').slice(-300)}`);
  return { ok: true, message: 'OpenCode installed.' };
}
