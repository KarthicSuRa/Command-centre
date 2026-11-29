const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLS = [
  ['proposed', 'Waiting for you'], ['approved', 'Approved'], ['running', 'Running'],
  ['needs_input', 'Needs input'], ['review', 'Review'], ['failed', 'Failed'], ['done', 'Done'],
];
const LABEL = Object.fromEntries(COLS);
let S = null;

async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { 'content-type': 'application/json' }, ...opts });
  if (r.status === 401) throw new Error('Not signed in: open the dashboard once with ?token=YOUR_TOKEN');
  return r.json();
}

function say(text) {
  const el = $('#reply');
  el.textContent = text;
  el.hidden = !text;
}

async function act(id, verb) {
  const r = await api(`/api/tasks/${id}/${verb}`, { method: 'POST' });
  say(r.text);
  refresh();
}

function rel(iso) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

function inHours(h) {
  if (h === null || h === undefined) return 'no reset';
  return h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`;
}

const projName = (slug) => S.projects.find((p) => p.slug === slug)?.name || slug;

function actions(t) {
  const b = (verb, label, cls = 'small') => `<button class="${cls}" data-act="${verb}" data-id="${t.id}">${label}</button>`;
  const log = t.run?.log ? b('log', 'Log', 'small ghost') : '';
  switch (t.status) {
    case 'proposed': return (t.needs_second_yes ? b('yes', 'Yes, run it') : b('go', 'Go')) + b('drop', 'Drop', 'small ghost');
    case 'review': case 'needs_input': return b('accept', 'Accept') + b('retry', 'Retry', 'small ghost') + log;
    case 'failed': return b('retry', 'Retry') + b('drop', 'Drop', 'small ghost') + log;
    case 'running': return log;
    default: return log;
  }
}

function card(t) {
  return `<article class="card" style="--c: var(--${t.status})">
    <div class="meta"><b>${t.id}</b><span>${esc(projName(t.project))}</span><span class="tag">${esc(t.type)}</span><span class="tag">${esc(t.worker)}</span>${t.risk !== 'low' ? `<span class="tag">risk ${esc(t.risk)}</span>` : ''}</div>
    <div class="title">${esc(t.title)}</div>
    ${t.needs_second_yes && t.status === 'proposed' ? `<div class="warn">Touches ${esc((t.destructive || []).join(', '))}: needs a second yes.</div>` : ''}
    ${t.approval_note ? `<div class="warn">${esc(t.approval_note)}: approve again.</div>` : ''}
    ${t.note && t.status !== 'done' ? `<div class="note">${esc(t.note)}</div>` : ''}
    ${t.status === 'proposed' || t.status === 'approved' ? `<ul>${t.acceptance.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    ${t.depends_on?.length ? `<div class="meta">after ${t.depends_on.map(esc).join(', ')}</div>` : ''}
    <div class="actions">${actions(t)}</div>
  </article>`;
}

function renderBoard() {
  const recentDone = (t) => t.status !== 'done' || Date.now() - new Date(t.updated || t.created) < 3 * 864e5;
  const tasks = S.tasks.filter((t) => t.status !== 'dropped' && recentDone(t));
  $('#board').innerHTML = tasks.length ? `<div class="cols">${COLS.map(([s, label]) => {
    const xs = tasks.filter((t) => t.status === s).sort((a, b) => a.priority - b.priority);
    if (!xs.length && s !== 'proposed') return '';
    return `<div class="col"><h3>${label} <span class="n">${xs.length}</span></h3>${xs.map(card).join('') || '<div class="empty">Nothing here</div>'}</div>`;
  }).join('')}</div>` : '<div class="empty">No tasks yet. Type what you need above and Opus will propose task cards.</div>';
}

function renderGraph() {
  const live = S.tasks.filter((t) => t.status !== 'dropped' && (t.status !== 'done' || Date.now() - new Date(t.updated || t.created) < 7 * 864e5));
  if (!live.length) { $('#graph').innerHTML = '<div class="empty">The graph fills in as tasks are proposed.</div>'; return; }
  const byId = Object.fromEntries(live.map((t) => [t.id, t]));
  const depth = {};
  const d = (t, seen = new Set()) => {
    if (depth[t.id] !== undefined) return depth[t.id];
    if (seen.has(t.id)) return 0;
    seen.add(t.id);
    const parents = (t.depends_on || []).map((p) => byId[p]).filter(Boolean);
    depth[t.id] = parents.length ? Math.max(...parents.map((p) => d(p, seen))) + 1 : 0;
    return depth[t.id];
  };
  live.forEach((t) => d(t));
  const cols = [];
  live.sort((a, b) => a.project.localeCompare(b.project) || Number(a.id.slice(1)) - Number(b.id.slice(1)))
    .forEach((t) => { (cols[depth[t.id]] ||= []).push(t); });
  const W = 230; const H = 58; const GX = 70; const GY = 18; const PAD = 20;
  const pos = {};
  cols.forEach((col, i) => col.forEach((t, j) => { pos[t.id] = { x: PAD + i * (W + GX), y: PAD + j * (H + GY) }; }));
  const width = PAD * 2 + cols.length * W + (cols.length - 1) * GX;
  const height = PAD * 2 + Math.max(...cols.map((c) => c.length)) * (H + GY) - GY;
  const edges = live.flatMap((t) => (t.depends_on || []).filter((p) => pos[p]).map((p) => {
    const a = pos[p]; const b = pos[t.id];
    const x1 = a.x + W; const y1 = a.y + H / 2; const x2 = b.x; const y2 = b.y + H / 2;
    return `<path d="M${x1} ${y1} C${x1 + GX / 2} ${y1}, ${x2 - GX / 2} ${y2}, ${x2 - 6} ${y2}" fill="none" stroke="var(--quiet)" stroke-width="1.25" marker-end="url(#arr)"/>`;
  })).join('');
  const nodes = live.map((t) => {
    const { x, y } = pos[t.id];
    const title = t.title.length > 30 ? `${t.title.slice(0, 29)}…` : t.title;
    return `<g class="node" data-id="${t.id}" style="cursor:pointer">
      <rect x="${x}" y="${y}" width="${W}" height="${H}" rx="8" fill="var(--panel)" stroke="var(--${t.status})" stroke-width="${t.status === 'running' ? 2.5 : 1.5}"/>
      <rect x="${x}" y="${y}" width="5" height="${H}" rx="2" fill="var(--${t.status})"/>
      <text x="${x + 14}" y="${y + 21}" font-size="12.5" font-weight="600" fill="var(--ink)">${esc(t.id)} · ${esc(title)}</text>
      <text x="${x + 14}" y="${y + 41}" font-size="11.5" fill="var(--quiet)">${esc(LABEL[t.status] || t.status)} · ${esc(t.worker)}</text>
    </g>`;
  }).join('');
  $('#graph').innerHTML = `<div class="legend">${COLS.map(([s, l]) => `<span><i style="background:var(--${s})"></i>${l}</span>`).join('')}</div>
    <div class="graph-wrap"><svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Task dependency graph">
    <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--quiet)"/></marker></defs>
    ${edges}${nodes}</svg></div>`;
  document.querySelectorAll('#graph .node').forEach((n) => n.addEventListener('click', () => {
    $('#cmd-input').value = `show ${n.dataset.id.slice(1)}`;
    $('#cmd').requestSubmit();
  }));
}

function renderCapacity() {
  $('#capacity').innerHTML = `<div class="pools">${S.capacity.map((p) => {
    const known = p.used_pct !== null;
    return `<div class="pool ${p.burn_down && p.id !== 'human' ? 'burn' : ''}">
      <h4><span>${esc(p.label)}</span>${p.burn_down && p.id !== 'human' ? '<span class="badge">Use before reset</span>' : ''}</h4>
      ${p.id === 'human' ? '' : `<div class="bar ${known ? '' : 'unknown'}"><span style="width:${known ? p.used_pct : 0}%"></span></div>
      <div class="row"><span>${known ? `${p.used_pct}% used, reported ${rel(p.reported_at)}` : `usage unknown: send "usage ${esc(p.id)} 40"`}</span></div>`}
      <div class="row"><span>${p.hours_to_reset === null ? 'No reset window' : `Resets in ${inHours(p.hours_to_reset)}`}</span><span>${p.runs_this_period} runs this period</span></div>
      <div class="row"><span>${p.running} running · ${p.ready} ready · ${p.proposed} proposed</span>${p.days_to_expiry !== null ? `<span>expires in ${p.days_to_expiry}d</span>` : ''}</div>
      ${p.id !== 'human' ? `<div class="row"><button class="small ghost" data-fill="${esc(p.id)}">Fill this pool</button></div>` : ''}
    </div>`;
  }).join('')}</div>`;
}

function renderProjects() {
  $('#projects').innerHTML = `<div class="plist">${S.projects.map((p) => {
    const ts = S.tasks.filter((t) => t.project === p.slug);
    const c = (s) => ts.filter((t) => t.status === s).length;
    return `<div class="proj"><h4>${esc(p.name)}</h4>
      <div class="meta">P${esc(p.priority)} · ${esc(p.data_class)} · ${esc(p.works_in || '')}${p.google_account ? ` · account ${esc(p.google_account)}` : ''}</div>
      <div class="counts"><span>${c('proposed')} waiting</span><span>${c('running')} running</span><span>${c('review')} review</span><span>${c('done')} done</span></div>
      ${p.repo ? '' : '<div class="meta" style="margin-top:6px">No repo path set yet</div>'}
    </div>`;
  }).join('')}</div>`;
}

const EVT = {
  task_proposed: (e) => `Opus proposed ${e.task}: ${e.title}`,
  task_approved: (e) => `${e.task} approved (${e.by})`,
  run_started: (e) => `${e.task} started on ${e.worker}`,
  run_finished: (e) => `${e.task} finished (exit ${e.exit}${e.timed_out ? ', timed out' : ''})`,
  task_review: (e) => `${e.task} ready for review`,
  task_needs_input: (e) => `${e.task} needs input: ${e.note || ''}`,
  task_failed: (e) => `${e.task} failed: ${e.note || ''}`,
  task_done: (e) => `${e.task} done`,
  task_dropped: (e) => `${e.task} dropped`,
  task_revised: (e) => `${e.task} revised${e.was_approved ? ' (approval voided)' : ''}`,
  inbox_added: (e) => `Hint: ${e.text}`,
  planner_note: (e) => `Opus: ${e.text}`,
  idle_alarm: (e) => `${e.label}: ${e.left}, nothing queued before reset`,
  nudge_approve: (e) => `${e.label}: ${e.proposed} task(s) waiting for approval before reset`,
};

function renderActivity() {
  const xs = S.events.filter((e) => EVT[e.type]);
  $('#activity').innerHTML = xs.length ? `<ul class="feed">${xs.map((e) => `<li><time>${rel(e.ts)}</time><span>${esc(EVT[e.type](e))}</span></li>`).join('')}</ul>` : '<div class="empty">No activity yet.</div>';
}

function render() {
  document.body.classList.toggle('paused', S.paused);
  $('#pause').textContent = S.paused ? 'Resume' : 'Pause';
  $('#mode').textContent = `planner: ${S.planner_mode}${S.inbox ? ` · ${S.inbox} in inbox` : ''}`;
  const waiting = S.tasks.filter((t) => t.status === 'proposed' || t.status === 'needs_input').length;
  $('#waiting').hidden = !waiting;
  $('#waiting').textContent = window.innerWidth < 720 ? `${waiting} waiting` : `${waiting} waiting for you`;
  renderBoard(); renderGraph(); renderCapacity(); renderProjects(); renderActivity();
}

async function refresh() {
  try { S = await api('/api/state'); render(); } catch (e) { say(e.message); }
}

document.addEventListener('click', async (ev) => {
  const a = ev.target.closest('[data-act]');
  if (a) {
    if (a.dataset.act === 'log') {
      const r = await api(`/api/tasks/${a.dataset.id}/log`);
      $('#logtext').textContent = r.text; $('#logdlg').showModal();
    } else act(a.dataset.id, a.dataset.act);
  }
  const f = ev.target.closest('[data-fill]');
  if (f) { const r = await api('/api/command', { method: 'POST', body: JSON.stringify({ text: `fill ${f.dataset.fill}` }) }); say(r.text); refresh(); }
  const tab = ev.target.closest('.tabs button');
  if (tab) {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b === tab));
    document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('on', s.id === tab.dataset.tab));
  }
});

$('#cmd').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const text = $('#cmd-input').value.trim();
  if (!text) return;
  const r = await api('/api/command', { method: 'POST', body: JSON.stringify({ text }) });
  say(r.text);
  $('#cmd-input').value = '';
  refresh();
});

$('#pause').addEventListener('click', async () => {
  const r = await api('/api/command', { method: 'POST', body: JSON.stringify({ text: S?.paused ? 'resume' : 'pause' }) });
  say(r.text); refresh();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
refresh();
setInterval(refresh, 5000);
