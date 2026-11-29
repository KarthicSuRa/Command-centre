// Command words, shared by the dashboard's command box and the cc CLI.
// Pure: takes text, returns { text, buttons? }. No network here.
import { listTasks, readTask, approveTask, dropTask, acceptTask, retryTask } from '../lib/tasks.js';
import { capacity, updateState, reportUsage, readState } from '../lib/ledger.js';
import { getProject } from '../lib/projects.js';
import { config } from '../lib/config.js';
import { writeInbox, triggerPlanner } from '../lib/planner.js';

const tid = (n) => (/^t?\d+$/i.test(n) ? `T${String(n).replace(/^t/i, '')}` : n);

export function parse(text) {
  const s = text.trim();
  let m;
  if ((m = /^\/?(plan)\s*:?\s*(.+)$/is.exec(s))) return { cmd: 'plan', arg: m[2] };
  if ((m = /^\/?(edit)\s+t?(\d+)\s*:?\s*(.+)$/is.exec(s))) return { cmd: 'edit', ids: [tid(m[2])], arg: m[3] };
  if ((m = /^\/?(go|yes|drop|accept|retry|show)\b((?:[\s,]*t?\d+)*)\s*$/i.exec(s))) {
    return { cmd: m[1].toLowerCase(), ids: m[2].split(/[\s,]+/).filter(Boolean).map(tid) };
  }
  if ((m = /^\/?(usage)\s+([\w-]+)\s+(\d+)%?$/i.exec(s))) return { cmd: 'usage', pool: m[2], pct: Number(m[3]) };
  if ((m = /^\/?(fill)\s+([\w-]+)$/i.exec(s))) return { cmd: 'fill', pool: m[2] };
  if ((m = /^\/?(status|capacity|pause|resume|help|start)$/i.exec(s))) return { cmd: m[1].toLowerCase() };
  // Anything else is a hint for the planner: small verbal commands are the point.
  return { cmd: 'plan', arg: s };
}

export function card(t) {
  const p = getProject(t.project);
  const lines = [
    `${t.id} · ${p?.name || t.project} · ${t.type} → ${t.worker}`,
    t.title,
    ...t.acceptance.map((a) => `  ✓ ${a}`),
    `Budget ${t.budget.turns} turns / ${t.budget.minutes} min · risk ${t.risk}${t.depends_on?.length ? ` · after ${t.depends_on.join(', ')}` : ''}`,
  ];
  if (t.needs_second_yes) lines.push(`⚠ touches: ${t.destructive.join(', ')}; needs "yes ${t.id.slice(1)}"`);
  if (t.note) lines.push(`Note: ${t.note}`);
  return lines.join('\n');
}

export function buttonsFor(t) {
  const s = t.effective_status;
  if (s === 'proposed') return [[{ text: t.needs_second_yes ? `Yes, run ${t.id}` : `Go ${t.id}`, data: `${t.needs_second_yes ? 'yes' : 'go'}:${t.id}` }, { text: 'Drop', data: `drop:${t.id}` }]];
  if (s === 'review' || s === 'needs_input') return [[{ text: `Accept ${t.id}`, data: `accept:${t.id}` }, { text: 'Retry', data: `retry:${t.id}` }]];
  if (s === 'failed') return [[{ text: `Retry ${t.id}`, data: `retry:${t.id}` }, { text: 'Drop', data: `drop:${t.id}` }]];
  return undefined;
}

function fmtHours(h) {
  if (h === null) return 'no reset';
  return h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`;
}

export function statusText() {
  const all = listTasks();
  const by = (s) => all.filter((t) => t.effective_status === s);
  const line = (t) => `  ${t.id} ${t.title} (${t.worker})`;
  const out = [readState().paused ? 'PAUSED' : 'Running'];
  for (const [label, s] of [['Waiting for you', 'proposed'], ['Needs input', 'needs_input'], ['Review', 'review'], ['Running', 'running'], ['Approved, queued', 'approved'], ['Failed', 'failed']]) {
    const xs = by(s);
    if (xs.length) out.push(`${label} (${xs.length})`, ...xs.slice(0, 8).map(line));
  }
  const today = new Date().toISOString().slice(0, 10);
  out.push(`Done today: ${all.filter((t) => t.status === 'done' && (t.updated || '').startsWith(today)).length}`);
  return out.join('\n');
}

export function capacityText() {
  return capacity().map((p) => {
    const used = p.used_pct === null ? 'usage ?' : `${p.used_pct}% used`;
    const flag = p.burn_down ? '  ← use it before reset' : '';
    const exp = p.days_to_expiry !== null && p.days_to_expiry < 60 ? ` · expires in ${p.days_to_expiry}d` : '';
    return `${p.label}: ${used}, reset in ${fmtHours(p.hours_to_reset)}, ${p.ready} ready / ${p.proposed} proposed${exp}${flag}`;
  }).join('\n');
}

const HELP = `Talk to me in short lines. Anything that isn't a command goes to the planner.
plan: <hint>    Opus drafts task cards
go | go 12      approve all proposed, or one
yes 12          confirm a risky task
edit 12: ...    revise and re-propose
drop 12 · accept 12 · retry 12 · show 12
status · capacity · pause · resume
fill <pool>     propose work to use a pool before reset
usage <pool> <pct>  record usage (e.g. usage claude 40)`;

export function handle(text, by = 'you') {
  const c = parse(text);
  try {
    switch (c.cmd) {
      case 'help': case 'start': return { text: HELP };
      case 'plan': {
        writeInbox(c.arg);
        const r = triggerPlanner();
        return { text: r.started ? 'Got it. Opus is planning; task cards will follow here.' : 'Saved to the inbox. Your planner session will pick it up.' };
      }
      case 'edit': {
        writeInbox(`Revise ${c.ids[0]}: ${c.arg}`);
        triggerPlanner();
        return { text: `Asked Opus to revise ${c.ids[0]}. Any approval on it is void until you confirm again.` };
      }
      case 'fill': {
        if (!config().pools[c.pool]) return { text: `Unknown pool "${c.pool}". Pools: ${Object.keys(config().pools).join(', ')}` };
        writeInbox(`Propose up to 3 useful tasks for pool ${c.pool} from active projects' backlogs so its capacity is used before reset. Only workers in that pool.`);
        triggerPlanner();
        return { text: `Asked Opus for tasks to fill ${c.pool}.` };
      }
      case 'go': case 'yes': {
        if (c.cmd === 'yes' && !c.ids.length) return { text: 'Risky tasks are confirmed one by one: "yes 12".' };
        const ids = c.ids.length ? c.ids : listTasks({ status: 'proposed' }).map((t) => t.id);
        if (!ids.length) return { text: 'Nothing waiting for approval.' };
        const done = []; const msgs = [];
        for (const id of ids) {
          try { approveTask(id, by, { second: c.cmd === 'yes' }); done.push(id); } catch (e) { msgs.push(e.message); }
        }
        return { text: [done.length ? `Approved ${done.join(', ')}. Dispatching.` : '', ...msgs].filter(Boolean).join('\n') };
      }
      case 'drop': case 'accept': case 'retry': case 'show':
        if (!c.ids.length) return { text: `Which task? e.g. "${c.cmd} 12"` };
        break;
      default: break;
    }
    switch (c.cmd) {
      case 'drop': return { text: c.ids.map((id) => { dropTask(id, by); return `Dropped ${id}.`; }).join('\n') };
      case 'accept': return { text: c.ids.map((id) => { acceptTask(id, by); return `${id} done.`; }).join('\n') };
      case 'retry': return { text: c.ids.map((id) => { retryTask(id); return `${id} is back to proposed; approve to rerun.`; }).join('\n') };
      case 'show': {
        const t = readTask(c.ids[0]);
        return t ? { text: card(t), buttons: buttonsFor(t) } : { text: `No task ${c.ids[0]}.` };
      }
      case 'status': return { text: statusText() };
      case 'capacity': return { text: capacityText() };
      case 'usage': reportUsage(c.pool, c.pct); return { text: `Recorded ${c.pool} at ${c.pct}% used.` };
      case 'pause': updateState((s) => { s.paused = true; }); return { text: 'Paused. Running tasks finish; nothing new starts.' };
      case 'resume': updateState((s) => { s.paused = false; }); return { text: 'Resumed.' };
      default: return { text: HELP };
    }
  } catch (e) {
    return { text: e.message };
  }
}
