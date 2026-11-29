// Capacity ledger: when each pool resets, how much is left, what is queued for it.
// Usage % comes from you (or a reporter script): `cc usage claude 40`, or "usage claude 40"
// on the dashboard. The system counts its own runs from the event log.
import fs from 'node:fs';
import path from 'node:path';
import { P } from './paths.js';
import { config } from './config.js';
import { readAll } from './events.js';
import { listTasks, depsDone } from './tasks.js';

const STATE = () => path.join(P.ledger, 'state.json');
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function readState() {
  try { return JSON.parse(fs.readFileSync(STATE(), 'utf8')); } catch { return { pools: {}, paused: false, alarms: {}, cursor: 0 }; }
}

export function writeState(s) {
  fs.mkdirSync(P.ledger, { recursive: true });
  fs.writeFileSync(STATE(), JSON.stringify(s, null, 2) + '\n');
}

export function updateState(fn) {
  const s = readState();
  fn(s);
  writeState(s);
  return s;
}

// extra (from an official feed such as Claude Code's status line):
//   { source, resets_at, five_hour_pct, five_hour_resets_at }  — times as ISO strings
export function reportUsage(pool, usedPct, extra = {}) {
  if (!config().pools[pool]) throw new Error(`Unknown pool "${pool}"`);
  const pct = Math.max(0, Math.min(100, Number(usedPct)));
  if (Number.isNaN(pct)) throw new Error('usage must be a number 0-100');
  const rec = { used_pct: Math.round(pct * 10) / 10, reported_at: new Date().toISOString(), source: extra.source || 'manual' };
  for (const k of ['resets_at', 'five_hour_pct', 'five_hour_resets_at']) if (extra[k] !== undefined && extra[k] !== null) rec[k] = extra[k];
  return updateState((s) => { s.pools[pool] = rec; });
}

// Offset (ms) of a time zone at a given instant: local wall time minus UTC.
function tzOffset(date, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

function localDateParts(date, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short',
  }).formatToParts(date).map((p) => [p.type, p.value]));
  return { y: +parts.year, m: +parts.month, d: +parts.day, wd: parts.weekday.toLowerCase().slice(0, 3) };
}

// Wall-clock time in `tz` -> UTC Date.
function zoned(y, m, d, hh, mm, tz) {
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  return new Date(guess.getTime() - tzOffset(guess, tz));
}

export function nextWeeklyReset(spec, tz, now = new Date()) {
  if (!spec) return null;
  const [hh, mm] = String(spec.time || '00:00').split(':').map(Number);
  const target = DAYS.indexOf(String(spec.day).toLowerCase().slice(0, 3));
  if (target < 0) return null;
  const today = localDateParts(now, tz);
  const base = new Date(Date.UTC(today.y, today.m - 1, today.d));
  for (let i = 0; i <= 7; i += 1) {
    const day = new Date(base.getTime() + i * 864e5);
    if (day.getUTCDay() !== target) continue;
    const at = zoned(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hh, mm, tz);
    if (at > now) return at;
  }
  return null;
}

export function nextMonthlyReset(dayOfMonth, tz, now = new Date()) {
  if (!dayOfMonth) return null;
  const t = localDateParts(now, tz);
  let at = zoned(t.y, t.m, dayOfMonth, 0, 0, tz);
  if (at <= now) at = zoned(t.m === 12 ? t.y + 1 : t.y, t.m === 12 ? 1 : t.m + 1, dayOfMonth, 0, 0, tz);
  return at;
}

export function capacity(now = new Date()) {
  const cfg = config();
  const state = readState();
  const events = readAll();
  const tasks = listTasks();
  const bd = cfg.dispatcher || {};
  return Object.entries(cfg.pools).map(([id, p]) => {
    const rep = state.pools?.[id];
    // An official feed knows the real reset time; prefer it over the configured guess.
    const fed = rep?.resets_at && new Date(rep.resets_at) > now ? new Date(rep.resets_at) : null;
    const reset = fed || (p.weekly_reset ? nextWeeklyReset(p.weekly_reset, cfg.timezone, now)
      : nextMonthlyReset(p.monthly_reset_day, cfg.timezone, now));
    const periodMs = p.weekly_reset || fed ? 7 * 864e5 : 30 * 864e5;
    const periodStart = reset ? new Date(reset.getTime() - periodMs) : new Date(0);
    // A report from before the last reset is stale: the pool has refilled.
    const used = rep && new Date(rep.reported_at) > periodStart ? rep.used_pct : null;
    const runs = events.filter((e) => e.type === 'run_started' && e.pool === id && new Date(e.ts) > periodStart).length;
    const mine = tasks.filter((t) => t.pool === id);
    const hoursToReset = reset ? (reset - now) / 36e5 : null;
    const left = used === null ? null : 100 - used;
    const daysToExpiry = p.expires ? Math.ceil((new Date(p.expires) - now) / 864e5) : null;
    return {
      id,
      label: p.label || id,
      used_pct: used,
      left_pct: left,
      reported_at: rep?.reported_at || null,
      source: used === null ? null : rep?.source || 'manual',
      five_hour_pct: used !== null && rep?.five_hour_resets_at && new Date(rep.five_hour_resets_at) > now ? rep.five_hour_pct : null,
      five_hour_resets_at: rep?.five_hour_resets_at && new Date(rep.five_hour_resets_at) > now ? rep.five_hour_resets_at : null,
      next_reset: reset ? reset.toISOString() : null,
      hours_to_reset: hoursToReset === null ? null : Math.round(hoursToReset * 10) / 10,
      runs_this_period: runs,
      running: mine.filter((t) => t.status === 'running').length,
      ready: mine.filter((t) => t.effective_status === 'approved' && depsDone(t)).length,
      proposed: mine.filter((t) => t.effective_status === 'proposed').length,
      max_parallel: p.max_parallel ?? 1,
      expires: p.expires || null,
      days_to_expiry: daysToExpiry,
      // Burn-down: reset is close and a real chunk is still unused (unknown usage counts as unused).
      burn_down: hoursToReset !== null && hoursToReset <= (bd.burn_down_hours ?? 24)
        && (left === null || left >= (bd.burn_down_min_left_pct ?? 30)),
    };
  });
}
