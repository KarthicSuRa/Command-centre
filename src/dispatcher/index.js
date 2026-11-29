// The dispatcher loop. Only ever starts tasks with a VERIFIED human approval.
import { config } from '../lib/config.js';
import { listTasks, depsDone, setStatus } from '../lib/tasks.js';
import { capacity, readState, updateState } from '../lib/ledger.js';
import { emit, readAll } from '../lib/events.js';
import { runTask } from './runner.js';
import { claudePaused } from '../lib/spend.js';
import { isIde, handOff, finishReported } from './ide.js';

const active = new Map(); // task id -> promise

export function recoverOrphans() {
  for (const t of listTasks({ status: 'running' })) {
    if (!active.has(t.id) && t.proposed_by !== 'demo' && t.run?.mode !== 'ide') setStatus(t.id, 'failed', { note: 'dispatcher restarted during the run; retry when ready' });
  }
}

export function pickNext(now = new Date()) {
  const pools = Object.fromEntries(capacity(now).map((p) => [p.id, p]));
  const ready = listTasks()
    .filter((t) => t.effective_status === 'approved' && t.approval_verified && depsDone(t) && !active.has(t.id))
    .filter((t) => t.proposed_by !== 'demo') // sample tasks are for looking at, never for running
    .filter((t) => !(t.pool === 'claude' && claudePaused())); // keep your share of the Pro limits
  ready.sort((a, b) => (Number(pools[b.pool]?.burn_down) - Number(pools[a.pool]?.burn_down))
    || (a.priority - b.priority) || (Number(a.id.slice(1)) - Number(b.id.slice(1))));
  const lastStart = {};
  for (const e of readAll()) if (e.type === 'run_started') lastStart[e.pool] = e.ts;
  const cfgPools = config().pools;
  const cfgWorkers = config().workers;
  const running = {};
  for (const t of listTasks({ status: 'running' }).filter((x) => x.proposed_by !== 'demo' && x.run?.mode !== 'ide')) running[t.pool] = (running[t.pool] || 0) + 1;
  const picks = [];
  for (const t of ready) {
    // IDE tasks just join that window's queue; you decide when the window works on them.
    if (cfgWorkers[t.worker]?.kind === 'ide') { picks.push(t); continue; }
    const cap = pools[t.pool]?.max_parallel ?? 1;
    const gap = (cfgPools[t.pool]?.min_gap_seconds || 0) * 1000;
    if (gap && lastStart[t.pool] && now - new Date(lastStart[t.pool]) < gap) continue;
    if ((running[t.pool] || 0) < cap) {
      picks.push(t);
      running[t.pool] = (running[t.pool] || 0) + 1;
      if (gap) lastStart[t.pool] = now.toISOString(); // one start per gap, even within a tick
    }
  }
  return picks;
}

// Nudges so capacity doesn't expire unused. Rate-limited per pool.
export function nudges(now = new Date()) {
  const cfg = config();
  const every = (cfg.dispatcher?.idle_alarm_every_hours ?? 12) * 36e5;
  const state = readState();
  const out = [];
  for (const p of capacity(now)) {
    if (!p.burn_down || p.id === 'human' || p.ready > 0 || p.running > 0) continue;
    const last = state.alarms?.[p.id];
    if (last && now - new Date(last) < every) continue;
    const left = p.left_pct === null ? 'unknown usage' : `${p.left_pct}% left`;
    const kind = p.proposed > 0 ? 'nudge_approve' : 'idle_alarm';
    out.push(emit(kind, { pool: p.id, label: p.label, left, hours_to_reset: p.hours_to_reset, proposed: p.proposed }));
    updateState((s) => { s.alarms = { ...(s.alarms || {}), [p.id]: now.toISOString() }; });
  }
  return out;
}

export async function tick() {
  if (readState().paused) return [];
  const started = [];
  for (const t of pickNext()) {
    if (isIde(t.worker)) { handOff(t); started.push(t.id); continue; } // waits for its IDE window
    const p = runTask(t).catch((e) => setStatus(t.id, 'failed', { note: `dispatcher error: ${e.message}` }))
      .finally(() => active.delete(t.id));
    active.set(t.id, p);
    started.push(t.id);
  }
  if (!active.has('ide-finish')) {
    const f = finishReported().finally(() => active.delete('ide-finish'));
    active.set('ide-finish', f);
  }
  nudges();
  return started;
}

export async function drain() {
  await Promise.all([...active.values()]);
}

export async function loop() {
  const secs = config().dispatcher?.tick_seconds ?? 30;
  recoverOrphans();
  emit('dispatcher_started', {});
  console.log(`[dispatcher] running, tick ${secs}s`);
  for (;;) {
    try {
      const s = await tick();
      if (s.length) console.log(`[dispatcher] started ${s.join(', ')}`);
    } catch (e) { console.error('[dispatcher]', e); }
    await new Promise((r) => setTimeout(r, secs * 1000));
  }
}
