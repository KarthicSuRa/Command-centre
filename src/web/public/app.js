/* Command Centre dashboard. Vanilla JS, no build step. */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const phone = window.matchMedia('(max-width: 860px)');
const nf = new Intl.NumberFormat();
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const resetFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const HOLD_MS = 1200;

/* ---------- Icons (24px, stroke) ---------- */
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  tasks: '<path d="m3 6 2 2 3-3M3 13l2 2 3-3M11 6h10M11 13h10M11 20h10"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.8"/><path d="M16.5 14.6c2.6.2 4.3 1.9 5 5.4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
  sparkles: '<path d="M12 3l1.8 4.6L18 9.5l-4.2 1.9L12 16l-1.8-4.6L6 9.5l4.2-1.9z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="m12 16 4-5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.01"/>',
  message: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  dashed: '<circle cx="12" cy="12" r="9" stroke-dasharray="3.2 3"/>',
  retry: '<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
  terminal: '<path d="m5 7 5 5-5 5M12 18h7"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13v2M15 13v2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  live: '<circle cx="12" cy="12" r="2.5"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
  graph: '<circle cx="5" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="12" r="2.5"/><path d="M7.5 6.5 16.5 11M7.5 17.5l9-5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  layers: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
  coins: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7M9 15v3c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.6-2.4-2.9-5.5-3"/>',
};
const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

/* ---------- Vocabulary ---------- */
const STATUS = {
  proposed: { label: 'Waiting for your go', icon: 'dashed' },
  approved: { label: 'Approved', icon: 'check' },
  running: { label: 'Running', icon: 'play' },
  review: { label: 'Ready to review', icon: 'eye' },
  needs_input: { label: 'Needs your answer', icon: 'message' },
  failed: { label: 'Failed', icon: 'alert' },
  done: { label: 'Done', icon: 'checkCircle' },
  dropped: { label: 'Dropped', icon: 'x' },
};
const sv = (s) => `--c: var(--${s}); --c-soft: var(--${s}-soft)`;
const pill = (s) => `<span class="pill" style="${sv(s)}">${STATUS[s]?.label || s}</span>`;
const NEEDS_YOU = ['proposed', 'needs_input', 'review', 'failed'];
const LANES = [['proposed', 'Proposed'], ['approved', 'Approved'], ['running', 'Running'], ['review', 'Review'], ['done', 'Done']];
const laneOf = (s) => (s === 'needs_input' || s === 'failed' ? 'running' : s);

const AGENTS = {
  claude: { short: 'CP', color: '#f97316', name: 'Claude Pro', role: 'Planner and hard problems' },
  'antigravity-a': { short: 'A', color: '#4f6bff', name: 'Antigravity A', role: 'Main coder' },
  'antigravity-b': { short: 'B', color: '#8b5cf6', name: 'Antigravity B', role: 'Coder in IDE window B' },
  'antigravity-c': { short: 'C', color: '#06b6d4', name: 'Antigravity C', role: 'Coder in IDE window C' },
  'opencode-free': { short: 'OC', color: '#10b981', name: 'OpenCode free', role: 'Tests, docs, boilerplate' },
  human: { short: 'You', color: '#f43f5e', name: 'You', role: 'Deep Research, NotebookLM, Veo' },
};
const agent = (pool) => AGENTS[pool] || { short: '?', color: '#64748b', name: pool, role: '' };

const VIEWS = [
  ['overview', 'Overview', 'home'],
  ['live', 'Live', 'live'],
  ['tasks', 'Tasks', 'tasks'],
  ['team', 'AI team', 'team'],
  ['projects', 'Projects', 'folder'],
  ['activity', 'Activity', 'activity'],
  ['settings', 'Settings', 'gear'],
];

/* ---------- State ---------- */
let S = null;
let lastJson = '';
let firstRender = true;
const seen = new Set();
const fresh = (key) => { const n = !seen.has(key); seen.add(key); return n && !firstRender ? 'is-new' : ''; };
const view = () => { const v = new URLSearchParams(location.search).get('view'); return VIEWS.some(([k]) => k === v) ? v : 'overview'; };
const projectName = (slug) => S.projects.find((p) => p.slug === slug)?.name || slug;
const tasksIn = (statuses) => S.tasks.filter((t) => statuses.includes(t.status));
const live = () => S.tasks.filter((t) => t.status !== 'dropped' && (t.status !== 'done' || Date.now() - new Date(t.updated || t.created) < 7 * 864e5));

function ago(iso) {
  const s = Math.round((new Date(iso) - Date.now()) / 1000); const a = Math.abs(s);
  if (a < 45) return 'just now';
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
}
const inHours = (h) => (h === null || h === undefined ? '' : h < 1 ? 'in under 1h' : h < 48 ? `in ${Math.round(h)}h` : `in ${Math.round(h / 24)}d`);

async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { 'content-type': 'application/json' }, ...opts });
  if (r.status === 401) throw new Error('This device isn’t signed in. Open the dashboard once with ?token=YOUR_TOKEN.');
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json()).error; } catch { /* not json */ }
    throw new Error(msg || `The server answered ${r.status}. Check that “cc up” is still running.`);
  }
  return r.json();
}
const command = (text) => api('/api/command', { method: 'POST', body: JSON.stringify({ text }) });

/* ---------- Toasts ---------- */
function say(text, kind = 'info') {
  if (!text) return;
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span class="ti">${icon(kind === 'ok' ? 'check' : kind === 'warn' ? 'alert' : 'sparkles')}</span><span></span>`;
  t.lastChild.textContent = text;
  box.append(t);
  while (box.children.length > 3) box.firstElementChild.remove();
  const leave = () => { t.classList.add('leaving'); t.addEventListener('transitionend', () => t.remove(), { once: true }); setTimeout(() => t.remove(), 450); };
  let timer = setTimeout(leave, 5000);
  t.addEventListener('pointerenter', () => clearTimeout(timer));
  t.addEventListener('pointerleave', () => { timer = setTimeout(leave, 2000); });
}

/* ---------- Pieces ---------- */
function actions(t, size = 'sm') {
  const b = (verb, label, cls, ic) => `<button type="button" class="btn ${size} ${cls}" data-act="${verb}" data-id="${t.id}" data-key="${verb}-${t.id}">${ic ? icon(ic) : ''}${label}</button>`;
  switch (t.status) {
    case 'proposed':
      return (t.needs_second_yes
        ? `<button type="button" class="btn ${size} hold" data-hold="yes" data-id="${t.id}" data-key="hold-${t.id}" style="--hold:${HOLD_MS}ms" aria-label="Press and hold to run ${t.id}"><span class="fill" aria-hidden="true"></span>${icon('zap')}Hold to run</button>`
        : b('go', 'Approve', 'go', 'check')) + b('drop', 'Drop', 'ghost');
    case 'review': return b('accept', 'Accept', 'go', 'check') + b('retry', 'Retry', 'ghost', 'retry');
    case 'needs_input': return b('accept', 'Mark done', 'go', 'check') + b('retry', 'Retry', 'ghost', 'retry');
    case 'failed': return b('retry', 'Retry', 'primary', 'retry') + b('drop', 'Drop', 'ghost');
    default: return '';
  }
}

function needsRow(t) {
  const a = agent(t.pool);
  const risky = t.needs_second_yes && t.status === 'proposed';
  const note = t.status === 'proposed'
    ? (risky ? `<span class="warn">Touches ${esc((t.destructive || []).join(', '))}: hold the button to run it.</span>` : t.approval_note ? '<span class="warn">Changed since you approved it. Approve again.</span>' : '')
    : (t.note ? `<p class="row-note">${esc(t.note)}</p>` : '');
  return `<div class="row-item ${fresh(`row:${t.id}:${t.status}`)}" data-row="${t.id}">
    <span class="s-ico" style="${sv(t.status)}">${icon(STATUS[t.status].icon)}</span>
    <div class="row-main">
      <div class="row-title"><span class="tid">${t.id}</span><button type="button" class="t" data-act="open" data-id="${t.id}">${esc(t.title)}</button></div>
      <div class="row-meta">${pill(t.status)}<span class="tag"><span class="sw" style="--a:${a.color}"></span>${esc(a.name)}</span><span class="tag">${esc(projectName(t.project))}</span></div>
      ${note}
    </div>
    <div class="row-actions">${actions(t)}</div>
  </div>`;
}

function mini(t) {
  const a = agent(t.pool);
  return `<button type="button" class="mini ${fresh(`mini:${t.id}`)}" data-act="open" data-id="${t.id}" data-flip="${t.id}" style="${sv(t.status)}" aria-label="${t.id}: ${esc(t.title)}, ${STATUS[t.status].label}">
    <span class="t">${esc(t.title)}</span>
    <span class="m"><span class="av" style="--a:${a.color}${a.short.length > 2 ? ';font-size:7px' : ''}">${esc(a.short)}</span><span>${t.id}</span>${t.status === 'needs_input' || t.status === 'failed' ? `<span style="color:var(--${t.status});font-weight:700">${STATUS[t.status].label}</span>` : `<span>${esc(projectName(t.project))}</span>`}</span>
  </button>`;
}

function ring(p, color) {
  const known = p.used_pct !== null;
  const left = known ? Math.round(100 - p.used_pct) : 0;
  const C = 2 * Math.PI * 21;
  return `<div class="ring" role="img" aria-label="${known ? `${left}% left` : 'usage not reported'}">
    <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="21" fill="none" stroke="#eef1f7" stroke-width="6"/>
    ${known ? `<circle cx="26" cy="26" r="21" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(left / 100) * C} ${C}"/>` : `<circle cx="26" cy="26" r="21" fill="none" stroke="#cbd2e0" stroke-width="6" stroke-dasharray="2 5"/>`}</svg>
    <b class="num">${known ? `${nf.format(left)}%` : '?'}</b>
  </div>`;
}

function agentCard(p) {
  const a = agent(p.id);
  const mine = S.tasks.filter((t) => t.pool === p.id);
  const running = mine.find((t) => t.status === 'running');
  const next = mine.find((t) => t.status === 'approved');
  const human = p.id === 'human';
  const doing = running ? `${icon('play')}<span>Running ${running.id}: ${esc(running.title)}</span>`
    : next ? `${icon('chevron')}<span>Next up ${next.id}: ${esc(next.title)}</span>`
    : human ? `<span>${tasksIn(['needs_input']).filter((t) => t.pool === 'human').length} task(s) for you</span>` : '<span>Idle, ready for work</span>';
  const reset = p.next_reset ? `Resets ${inHours(p.hours_to_reset)}` : 'No reset window';
  return `<div class="agent ${p.burn_down && !human ? 'burn' : ''}">
    <span class="avatar" style="--a:${a.color}">${esc(a.short)}</span>
    <div class="agent-main">
      <span class="agent-name">${esc(a.name)} ${p.burn_down && !human ? '<span class="badge-burn">Use before reset</span>' : ''}</span>
      <span class="agent-sub">${esc(a.role)}${human ? '' : ` · ${reset}`}</span>
      <span class="agent-doing">${doing}</span>
      ${human ? '' : p.source === 'claude-code'
        ? `<span class="live-src"><span class="live-dot"></span>Live from Claude Code${p.five_hour_pct !== null && p.five_hour_pct !== undefined ? ` · 5h window ${nf.format(Math.round(p.five_hour_pct))}% used` : ''}</span>`
        : `<span data-usage="${esc(p.id)}"><button type="button" class="set-usage" data-set-usage="${esc(p.id)}">${p.used_pct === null ? 'Set usage' : `Update usage (${nf.format(p.used_pct)}% used)`}</button></span>`}
    </div>
    ${human ? '' : ring(p, a.color)}
  </div>`;
}

const EVT = {
  task_proposed: (e) => ['bot', `<b>Opus</b> proposed ${e.task}: ${esc(e.title)}`],
  task_approved: (e) => ['user', `<b>You</b> approved ${e.task}`],
  run_started: (e) => [e.pool, `<b>${esc(agent(e.pool).name)}</b> started ${e.task}`],
  run_finished: (e) => [e.pool, `<b>${e.task}</b> ${e.timed_out ? 'ran out of time' : 'finished its run'}`],
  task_review: (e) => ['eye', `<b>${e.task}</b> is ready for your review`],
  task_needs_input: (e) => ['message', `<b>${e.task}</b> needs your answer: ${esc(e.note || '')}`],
  task_failed: (e) => ['alert', `<b>${e.task}</b> failed: ${esc(e.note || '')}`],
  task_done: (e) => ['checkCircle', `<b>${e.task}</b> is done`],
  task_dropped: (e) => ['x', `<b>${e.task}</b> was dropped`],
  task_revised: (e) => ['bot', `<b>Opus</b> revised ${e.task}${e.was_approved ? '; approve it again' : ''}`],
  inbox_added: (e) => ['user', `<b>You</b> asked: ${esc(e.text)}`],
  planner_note: (e) => ['bot', `<b>Opus:</b> ${esc(e.text)}`],
  idle_alarm: (e) => ['zap', `<b>${esc(e.label)}</b> has ${esc(e.left)} and nothing queued before its reset`],
  nudge_approve: (e) => ['zap', `<b>${esc(e.label)}</b> resets soon; ${e.proposed} task(s) await your approval`],
};
const WHO = { bot: ['#7b5cff', 'bot'], user: ['#0f172a', 'user'], eye: ['#8b5cf6', 'eye'], message: ['#f97316', 'message'], alert: ['#ef4444', 'alert'], checkCircle: ['#10b981', 'checkCircle'], x: ['#94a3b8', 'x'], zap: ['#f59e0b', 'zap'] };
function feed(n) {
  const xs = S.events.filter((e) => EVT[e.type]).slice(0, n);
  if (!xs.length) return emptyState('activity', 'Nothing has happened yet', 'Send Opus a request and the story of your team’s day starts here.');
  return `<ul class="feed">${xs.map((e) => {
    const [who, html] = EVT[e.type](e);
    const w = WHO[who];
    const av = w ? `<span class="who" style="--a:${w[0]};background:${w[0]}">${icon(w[1])}</span>` : `<span class="who" style="background:${agent(who).color}">${esc(agent(who).short)}</span>`;
    return `<li>${av}<p>${html}<time datetime="${e.ts}">${ago(e.ts)}</time></p></li>`;
  }).join('')}</ul>`;
}

function emptyState(ic, title, text, color = 'done') {
  return `<div class="empty"><span class="art" style="background:var(--${color}-soft);color:var(--${color})">${icon(ic)}</span><h3>${title}</h3><p>${text}</p></div>`;
}

function composer() {
  const chips = [
    ['sparkles', 'Plan next steps for Pulse Support 360', 'Pulse Support 360: what are the next most valuable tasks? Propose them.'],
    ['tasks', 'What’s happening?', 'status'],
    ['gauge', 'Show capacity', 'capacity'],
    ['zap', 'Use spare Antigravity B', 'fill antigravity-b'],
  ];
  return `<section class="composer" aria-labelledby="composer-h"><div class="composer-in">
    <h2 id="composer-h"><span class="spark">${icon('sparkles')}</span>What should your AI team do next?</h2>
    <form id="cmd" autocomplete="off">
      <label for="cmd-input" class="sr-only">Request or command for Opus</label>
      <input id="cmd-input" name="command" type="text" enterkeyhint="send" placeholder="Describe the work, or type a command like “go 12”…">
      <button class="btn primary" type="submit">${icon('send')}Send to Opus</button>
    </form>
    <div class="chips">${chips.map(([ic, label, text]) => `<button type="button" class="chip" data-chip="${esc(text)}">${icon(ic)}${esc(label)}</button>`).join('')}</div>
  </div></section>`;
}

function kpis() {
  const needs = tasksIn(NEEDS_YOU).length;
  const running = tasksIn(['running']).length;
  const weekAgo = Date.now() - 7 * 864e5;
  const done = S.tasks.filter((t) => t.status === 'done' && new Date(t.updated || t.created) > weekAgo).length;
  const burn = S.capacity.filter((p) => p.burn_down && p.id !== 'human').length;
  const tile = (cls, s, ic, val, lbl, href) => `<a class="card kpi click ${cls}" href="${href}" style="${sv(s)}"><span class="ico">${icon(ic)}</span><span class="val num">${nf.format(val)}</span><span class="lbl">${lbl}</span></a>`;
  return `<section class="kpis" aria-label="At a glance">
    ${tile(needs ? 'hot' : '', 'proposed', 'bell', needs, needs === 1 ? 'thing needs you' : 'things need you', '?view=tasks')}
    ${tile('', 'running', 'play', running, 'running now', '?view=tasks')}
    ${tile('', 'done', 'checkCircle', done, 'done this week', '?view=activity')}
    ${tile('', 'needs_input', 'zap', burn, burn === 1 ? 'pool to use before reset' : 'pools to use before reset', '?view=team')}
  </section>`;
}

function needsCard(limit = 6) {
  const order = { proposed: 0, needs_input: 1, review: 2, failed: 3 };
  const xs = tasksIn(NEEDS_YOU).sort((a, b) => order[a.status] - order[b.status] || a.priority - b.priority || Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const body = xs.length
    ? `<div class="rows">${xs.slice(0, limit).map(needsRow).join('')}</div>${xs.length > limit ? `<p class="sub" style="padding-top:8px"><a class="link" href="?view=tasks">${xs.length - limit} more in Tasks</a></p>` : ''}`
    : emptyState('checkCircle', 'You’re all caught up', 'Nothing is waiting for you. Ask Opus for the next piece of work above.');
  return `<section class="card"><div class="card-head"><h2>Needs your attention ${xs.length ? `<span class="pill" style="${sv('proposed')}">${xs.length}</span>` : ''}</h2></div><div class="card-body">${body}</div></section>`;
}

function pipelineCard(title = 'Pipeline') {
  const xs = live();
  return `<section class="card"><div class="card-head"><h2>${title}</h2><a class="link" href="?view=tasks">All tasks ${icon('chevron')}</a></div>
    <div class="card-body"><div class="pipeline">${LANES.map(([s, label]) => {
      const here = xs.filter((t) => laneOf(t.status) === s).sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1)));
      return `<div class="lane" style="${sv(s)}"><div class="lane-head"><span class="dot"></span>${label}<span class="n num">${here.length}</span></div>
        ${here.slice(0, 6).map(mini).join('') || '<div class="empty-lane">Nothing here</div>'}
        ${here.length > 6 ? `<div class="empty-lane">+${here.length - 6} more</div>` : ''}</div>`;
    }).join('')}</div></div></section>`;
}

function teamCard(limit) {
  const pools = S.capacity.slice(0, limit || 99);
  return `<section class="card"><div class="card-head"><h2>Your AI team</h2><a class="link" href="?view=team">Details ${icon('chevron')}</a></div>
    <div class="card-body"><div class="team">${pools.map(agentCard).join('')}</div></div></section>`;
}

function activityCard(n) {
  return `<section class="card"><div class="card-head"><h2>Activity</h2>${n < 50 ? `<a class="link" href="?view=activity">See all ${icon('chevron')}</a>` : ''}</div><div class="card-body">${feed(n)}</div></section>`;
}

function projectsView() {
  return `<section class="projects">${S.projects.map((p) => {
    const ts = S.tasks.filter((t) => t.project === p.slug && t.status !== 'dropped');
    const done = ts.filter((t) => t.status === 'done').length;
    const open = ts.length - done;
    const pct = ts.length ? Math.round((done / ts.length) * 100) : 0;
    const hue = [...p.slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
    const initials = p.name.split(/[\s/]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    return `<article class="card project">
      <div class="project-top"><span class="avatar" style="--a:hsl(${hue} 70% 52%)">${esc(initials)}</span>
        <div style="min-width:0"><h3>${esc(p.name)}</h3><p class="sub">${p.data_class === 'client' ? 'Client work' : 'Your project'} · ${esc(p.works_in || '')}${p.google_account ? ` · account ${esc(p.google_account)}` : ''}</p></div></div>
      <div class="bar" role="img" aria-label="${pct}% of tasks done"><i style="width:${pct}%"></i></div>
      <div class="project-foot"><span>${nf.format(open)} open · ${nf.format(done)} done</span><span>${p.repo ? 'Repo linked' : 'Add repo path'}</span></div>
    </article>`;
  }).join('')}</section>`;
}

/* ---------- Views ---------- */
function renderMain() {
  const v = view();
  const main = $('#main');
  if (v !== 'live') delete main.dataset.live;
  if (v !== 'settings') delete main.dataset.settings;
  if (v === 'settings') { if (main.dataset.settings !== '1') { main.dataset.settings = '1'; loadSettings(); } return; }
  if (v === 'overview') {
    main.innerHTML = `${composer()}${kpis()}<div class="cols"><div class="stack">${needsCard()}${activityCard(6)}</div><div class="stack">${teamCard()}</div></div>${pipelineCard()}`;
  } else if (v === 'live') {
    renderLive(main);
    return;
  } else if (v === 'tasks') {
    main.innerHTML = `${composer()}${needsCard(50)}${pipelineCard('All tasks')}`;
  } else if (v === 'team') {
    main.innerHTML = `${kpis()}${teamCard()}`;
  } else if (v === 'projects') {
    main.innerHTML = projectsView();
  } else {
    main.innerHTML = activityCard(60);
  }
}

function renderChrome() {
  const v = view();
  const needs = tasksIn(NEEDS_YOU).length;
  const link = (k, label, ic, cls) => `<a href="?view=${k}" data-view="${k}" ${v === k ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span>${k === 'tasks' && needs ? `<span class="count num">${nf.format(needs)}</span>` : ''}</a>`;
  $('#nav').innerHTML = VIEWS.map(([k, l, i]) => link(k, l, i)).join('');
  $('#tabbar').innerHTML = VIEWS.filter(([k]) => !['activity', 'projects'].includes(k)).map(([k, l, i]) => link(k, l === 'AI team' ? 'Team' : l, i)).join('');

  const h = new Date().getHours();
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  $('#greeting').textContent = S.owner ? `${hello}, ${S.owner}` : hello;
  const running = tasksIn(['running']).length;
  $('#today').textContent = `${dayFmt.format(new Date())}. ${needs ? `${nf.format(needs)} ${needs === 1 ? 'thing needs' : 'things need'} you` : 'Nothing needs you'}, ${nf.format(running)} running.`;

  document.body.classList.toggle('paused', S.paused);
  const sw = $('#pause');
  sw.setAttribute('aria-checked', String(!S.paused));
  sw.querySelector('.switch-label').textContent = S.paused ? 'Paused' : 'Dispatching';
  sw.setAttribute('aria-label', S.paused ? 'Dispatching is paused. Turn on.' : 'Dispatching is on. Pause.');
  $('#dispatch-status').innerHTML = `<div class="status-card"><div class="row"><span class="live-dot"></span>${S.paused ? 'Paused' : 'Dispatching'}</div>
    <p>${S.paused ? 'Running tasks finish; nothing new starts.' : `Planner: ${esc(S.planner_mode)}${S.inbox ? `. ${S.inbox} request${S.inbox === 1 ? '' : 's'} with Opus.` : '.'}`}</p></div>`;
  document.title = needs ? `(${needs}) Command Centre` : 'Command Centre';
}

function render() {
  const before = new Map([...document.querySelectorAll('[data-flip]')].map((el) => [el.dataset.flip, el.getBoundingClientRect()]));
  const focusKey = document.activeElement?.dataset?.key;
  const draft = $('#cmd-input')?.value || '';
  const hadFocus = document.activeElement?.id === 'cmd-input';
  renderChrome();
  renderMain();
  if ($('#cmd-input')) { $('#cmd-input').value = draft; if (hadFocus) $('#cmd-input').focus({ preventScroll: true }); }
  if (focusKey) document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
  if ($('#detail').open) syncHash();
  firstRender = false;
  if (reduceMotion.matches) return;
  for (const el of document.querySelectorAll('[data-flip]')) {
    const a = before.get(el.dataset.flip); if (!a) continue;
    const b = el.getBoundingClientRect();
    const dx = a.left - b.left; const dy = a.top - b.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' });
  }
}

async function refresh(force = false) {
  try {
    const next = await api('/api/state');
    const json = JSON.stringify({ ...next, now: 0 });
    if (!force && json === lastJson) return;
    lastJson = json; S = next; render();
  } catch (e) { say(e.message, 'warn'); }
}


/* ---------- Live view ---------- */
const NS = 'http://www.w3.org/2000/svg';
const logBuf = new Map(); // task id -> recent log text
let consoleTask = null;
const STAGES = [['working', 'Working'], ['checking', 'Checks'], ['reviewing', 'Review'], ['fixing', 'Fix']];
const ROLE_LABEL = {
  'claude-reviewer': 'Sonnet reviewer', 'claude-triage': 'Haiku triage', 'claude-sonnet': 'Sonnet worker',
  'claude-haiku': 'Haiku worker', 'claude-opus-review': 'Opus', planner: 'Opus planner',
};

function layout() {
  const pools = S.capacity;
  const H = Math.max(440, pools.length * 64 + 40);
  const cy = H / 2;
  const ys = pools.map((_, i) => 40 + i * ((H - 80) / Math.max(1, pools.length - 1)));
  return {
    H, cy,
    you: { x: 64, y: cy }, opus: { x: 225, y: cy }, disp: { x: 395, y: cy },
    agents: Object.fromEntries(pools.map((p, i) => [p.id, { x: 640, y: ys[i] }])),
    review: { x: 900, y: cy - 78 }, done: { x: 900, y: cy + 78 },
  };
}
const curve = (x1, y1, x2, y2) => { const m = (x1 + x2) / 2; return `M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}`; };
const PATHS = {
  youOpus: (L) => `M${L.you.x + 34} ${L.cy} H${L.opus.x - 62}`,
  opusDisp: (L) => `M${L.opus.x + 62} ${L.cy} H${L.disp.x - 56}`,
  dispAgent: (L, id) => curve(L.disp.x + 56, L.cy, L.agents[id].x - 102, L.agents[id].y),
  agentReview: (L, id) => curve(L.agents[id].x + 102, L.agents[id].y, L.review.x - 72, L.review.y),
  reviewAgent: (L, id) => curve(L.review.x - 72, L.review.y, L.agents[id].x + 102, L.agents[id].y),
  agentDone: (L, id) => curve(L.agents[id].x + 102, L.agents[id].y, L.done.x - 72, L.done.y),
  reviewDone: (L) => `M${L.review.x} ${L.review.y + 28} V${L.done.y - 28}`,
};

const elapsed = (iso) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function scene() {
  const L = layout();
  const running = tasksIn(['running']);
  const byPool = Object.fromEntries(running.map((t) => [t.pool, t]));
  const reviewing = running.filter((t) => t.stage?.stage === 'reviewing');
  const fixing = running.filter((t) => t.stage?.stage === 'fixing');
  const queued = tasksIn(['approved']).length;
  const proposed = tasksIn(['proposed']).length;
  const edge = (d, active, color, dashed) => `<path class="edge ${active ? 'active' : ''} ${dashed ? 'dashed' : ''}" d="${d}" style="--c:${color}"/>`;
  const edges = [
    edge(PATHS.youOpus(L), S.inbox > 0, '#7b5cff'),
    edge(PATHS.opusDisp(L), queued + proposed > 0, '#4f6bff'),
    ...S.capacity.map((p) => edge(PATHS.dispAgent(L, p.id), !!byPool[p.id], agent(p.id).color)),
    ...S.capacity.filter((p) => p.id !== 'human').map((p) => edge(PATHS.agentReview(L, p.id), reviewing.some((t) => t.pool === p.id) || fixing.some((t) => t.pool === p.id), fixing.some((t) => t.pool === p.id) ? '#f97316' : '#8b5cf6', fixing.some((t) => t.pool === p.id))),
    edge(PATHS.reviewDone(L), tasksIn(['review']).length > 0, '#10b981'),
  ].join('');
  const agentsSvg = S.capacity.map((p) => {
    const a = agent(p.id); const { x, y } = L.agents[p.id]; const t = byPool[p.id];
    const st = t?.stage?.stage; const stLabel = STAGES.find(([k]) => k === st)?.[1] || (st === 'triaging' ? 'Explaining failure' : st === 'waiting_ide' ? `Waiting for IDE ${t.run?.account || ''}` : 'Working');
    const line2 = t ? `${t.id} · ${stLabel}` : p.id === 'human' ? `${S.tasks.filter((x2) => x2.pool === 'human' && x2.status === 'needs_input').length} waiting for you` : 'Idle';
    return `<g class="anode ${t ? 'busy' : ''}" data-act="${t ? 'open' : ''}" data-id="${t ? t.id : ''}" style="--a:${a.color}" transform="translate(${x - 102} ${y - 26})">
      <rect class="pulse" x="-4" y="-4" width="212" height="60" rx="16"/>
      <rect class="box" width="204" height="52" rx="13"/>
      <circle cx="26" cy="26" r="15" fill="${a.color}"/>
      <text x="26" y="30" text-anchor="middle" class="av">${esc(a.short)}</text>
      <text x="50" y="22" class="nm">${esc(a.name)}</text>
      <text x="50" y="39" class="st">${esc(line2)}</text>
      ${t ? `<text x="194" y="22" text-anchor="end" class="tm" data-since="${esc(t.run?.started || t.stage?.since || '')}">${t.run?.started ? elapsed(t.run.started) : ''}</text>` : ''}
    </g>`;
  }).join('');
  const box = (x, y, w, h, title, sub, cls) => `<g class="cnode ${cls}" transform="translate(${x - w / 2} ${y - h / 2})"><rect width="${w}" height="${h}" rx="16"/><text x="${w / 2}" y="${h / 2 - 3}" text-anchor="middle" class="nm">${title}</text><text x="${w / 2}" y="${h / 2 + 15}" text-anchor="middle" class="st">${sub}</text></g>`;
  return `<svg id="scene" viewBox="0 0 1000 ${L.H}" role="img" aria-label="Live map of work flowing from you to Opus, the dispatcher, each subscription, review and done">
      <defs><linearGradient id="opusg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f6bff"/><stop offset="1" stop-color="#a24bff"/></linearGradient></defs>
      ${edges}
      <g class="cnode you" transform="translate(${L.you.x} ${L.cy})"><circle r="34"/><text y="5" text-anchor="middle" class="nm">You</text></g>
      ${box(L.opus.x, L.cy, 124, 70, 'Opus', S.inbox ? `${S.inbox} request${S.inbox === 1 ? '' : 's'}` : 'planner', 'opus')}
      ${box(L.disp.x, L.cy, 112, 70, 'Dispatcher', `${queued} queued`, S.paused ? 'disp paused' : 'disp')}
      ${agentsSvg}
      ${box(L.review.x, L.review.y, 144, 56, 'Sonnet review', reviewing.length ? `${reviewing.length} reviewing` : fixing.length ? `${fixing.length} fixing` : 'idle', 'rev')}
      ${box(L.done.x, L.done.y, 144, 56, 'Ready for you', `${tasksIn(['review']).length} to accept`, 'done')}
    </svg>`;
}

function fly(d, color) {
  if (reduceMotion.matches) return;
  const svg = $('#tokens'); if (!svg || !d) return;
  const c = document.createElementNS(NS, 'circle');
  c.setAttribute('r', '7'); c.setAttribute('fill', color); c.setAttribute('class', 'token');
  const am = document.createElementNS(NS, 'animateMotion');
  am.setAttribute('dur', '0.9s'); am.setAttribute('path', d); am.setAttribute('fill', 'freeze'); am.setAttribute('begin', 'indefinite');
  am.setAttribute('calcMode', 'spline'); am.setAttribute('keyTimes', '0;1'); am.setAttribute('keySplines', '0.77 0 0.175 1');
  c.appendChild(am); svg.appendChild(c);
  try { am.beginElement(); } catch { /* SMIL unsupported */ }
  setTimeout(() => c.remove(), 1100);
}

function flyFor(e) {
  if (view() !== 'live' || !S) return;
  const L = layout();
  const pool = e.pool || S.tasks.find((t) => t.id === e.task)?.pool;
  const color = pool ? agent(pool).color : '#4f6bff';
  if (e.type === 'inbox_added') fly(PATHS.youOpus(L), '#7b5cff');
  else if (e.type === 'task_proposed' || e.type === 'task_approved') fly(PATHS.opusDisp(L), '#4f6bff');
  else if (e.type === 'run_started' && L.agents[pool]) fly(PATHS.dispAgent(L, pool), color);
  else if (e.type === 'stage' && e.stage === 'reviewing' && L.agents[pool]) fly(PATHS.agentReview(L, pool), '#8b5cf6');
  else if (e.type === 'stage' && e.stage === 'fixing' && L.agents[pool]) fly(PATHS.reviewAgent(L, pool), '#f97316');
  else if (e.type === 'run_finished' && e.status === 'review') fly(PATHS.reviewDone(L), '#10b981');
}

function metricTiles() {
  const m = S.metrics || {};
  const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });
  const tile = (s, ic, val, lbl, extra = '') => `<div class="card kpi" style="${sv(s)}"><span class="ico">${icon(ic)}</span><span class="val num">${val}</span><span class="lbl">${lbl}</span>${extra}</div>`;
  return `<section class="kpis" aria-label="Efficiency">
    ${tile('done', 'checkCircle', m.first_try_pct === null || m.first_try_pct === undefined ? '–' : `${m.first_try_pct}%`, m.runs ? `pass first try (${nf.format(m.runs)} runs)` : 'first-try pass rate (no runs yet)')}
    ${tile('review', 'retry', nf.format(m.auto_fixed || 0), 'fixed by the loop, not by you')}
    ${tile('running', 'play', m.avg_minutes === null || m.avg_minutes === undefined ? '–' : `${m.avg_minutes} min`, 'average run')}
    ${tile('needs_input', 'coins', money.format(m.month_cost_usd || 0), 'of Claude work this month at API prices, included in Pro')}
  </section>`;
}

function consoleCard() {
  const running = tasksIn(['running']);
  if (!running.find((t) => t.id === consoleTask)) consoleTask = running[0]?.id || null;
  if (!running.length) return `<section class="card" id="console-card"><div class="card-head"><h2>${icon('terminal')}Live console</h2></div><div class="card-body">${emptyState('terminal', 'Nothing running right now', 'When a task starts, its output streams here as the agent works.', 'running')}</div></section>`;
  const t = running.find((x) => x.id === consoleTask);
  const st = t.stage?.stage || 'working';
  const idx = STAGES.findIndex(([k]) => k === st);
  return `<section class="card" id="console-card"><div class="card-head"><h2>${icon('terminal')}Live console</h2>
      <div class="tabs-mini">${running.map((x) => `<button type="button" class="${x.id === consoleTask ? 'on' : ''}" data-console="${x.id}" style="--a:${agent(x.pool).color}"><span class="sw"></span>${x.id}</button>`).join('')}</div></div>
    <div class="card-body">
      ${st === 'waiting_ide' ? `<p class="sub">Waiting in the IDE ${esc(t.run?.account || '')} queue. Open that window and say “work through my Command Centre queue”.</p>` : ''}
      <div class="stepper">${STAGES.map(([k, l], i) => `<span class="step ${i < idx ? 'past' : ''} ${i === idx ? 'now' : ''}">${l}</span>`).join('')}<span class="sub" style="margin-left:auto">${esc(agent(t.pool).name)} · <span data-since="${esc(t.run?.started || t.run?.handed_at || '')}">${(t.run?.started || t.run?.handed_at) ? elapsed(t.run.started || t.run.handed_at) : ''}</span></span></div>
      <p class="row-title" style="margin:10px 0"><span class="tid">${t.id}</span><span class="t">${esc(t.title)}</span></p>
      <pre class="console" id="console" aria-live="off">${esc(logBuf.get(t.id) || 'Waiting for output…')}</pre>
    </div></section>`;
}

function dagCard() {
  const xs = live().filter((t) => t.status !== 'done' || (t.depends_on || []).length || S.tasks.some((y) => (y.depends_on || []).includes(t.id)));
  if (!xs.length) return `<section class="card"><div class="card-head"><h2>${icon('graph')}Dependency graph</h2></div><div class="card-body">${emptyState('graph', 'No task graph yet', 'When Opus splits work into steps, you’ll see what runs after what.', 'review')}</div></section>`;
  const byId = Object.fromEntries(xs.map((t) => [t.id, t]));
  const depth = {};
  const d = (t, seenSet = new Set()) => {
    if (depth[t.id] !== undefined) return depth[t.id];
    if (seenSet.has(t.id)) return 0; seenSet.add(t.id);
    const ps = (t.depends_on || []).map((p) => byId[p]).filter(Boolean);
    depth[t.id] = ps.length ? Math.max(...ps.map((p) => d(p, seenSet))) + 1 : 0;
    return depth[t.id];
  };
  xs.forEach((t) => d(t));
  const cols = [];
  xs.sort((a, b) => a.project.localeCompare(b.project) || Number(a.id.slice(1)) - Number(b.id.slice(1))).forEach((t) => (cols[depth[t.id]] ||= []).push(t));
  const W = 230; const H = 56; const GX = 64; const GY = 14; const PAD = 14;
  const pos = {};
  cols.forEach((c, i) => c.forEach((t, j) => { pos[t.id] = { x: PAD + i * (W + GX), y: PAD + j * (H + GY) }; }));
  const width = PAD * 2 + cols.length * W + (cols.length - 1) * GX;
  const height = PAD * 2 + Math.max(...cols.map((c) => c.length)) * (H + GY) - GY;
  const edges = xs.flatMap((t) => (t.depends_on || []).filter((p) => pos[p]).map((p) => {
    const a = pos[p]; const b = pos[t.id];
    return `<path d="${curve(a.x + W, a.y + H / 2, b.x - 4, b.y + H / 2)}" class="dag-edge ${byId[p].status === 'done' ? 'met' : ''}" marker-end="url(#dagarr)"/>`;
  })).join('');
  const nodes = xs.map((t) => {
    const { x, y } = pos[t.id];
    const title = t.title.length > 28 ? `${t.title.slice(0, 27)}…` : t.title;
    return `<g class="dag-node" data-act="open" data-id="${t.id}" style="${sv(t.status)};--a:${agent(t.pool).color}" transform="translate(${x} ${y})">
      <rect width="${W}" height="${H}" rx="12"/><rect width="5" height="${H}" rx="2.5" class="bar"/>
      <text x="16" y="23" class="nm">${t.id} · ${esc(title)}</text>
      <text x="16" y="41" class="st">${STATUS[t.status].label} · ${esc(agent(t.pool).name)}</text></g>`;
  }).join('');
  return `<section class="card"><div class="card-head"><h2>${icon('graph')}Dependency graph</h2></div><div class="card-body"><div class="dag-wrap">
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Task dependency graph"><defs><marker id="dagarr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#94a3b8"/></marker></defs>${edges}${nodes}</svg></div></div></section>`;
}

function mixCard() {
  const m = S.metrics || {};
  const roles = Object.entries(m.cost_by_role || {}).sort((a, b) => b[1].cost_usd - a[1].cost_usd);
  const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
  const max = Math.max(0.0001, ...roles.map(([, v]) => v.cost_usd));
  const tier = [['Opus', 'plans from your hints', '#7b5cff'], ['Sonnet', 'reviews every run, hardest code', '#4f6bff'], ['Haiku', 'explains failures, routine client work', '#10b981'], ['Gemini', 'main coder via Antigravity (Google quota)', '#06b6d4'], ['OpenCode free', 'routine work on your own projects', '#94a3b8']];
  return `<section class="card"><div class="card-head"><h2>${icon('coins')}Model mix</h2></div><div class="card-body">
    <ul class="tiers">${tier.map(([n, d, c]) => `<li><span class="sw" style="background:${c}"></span><b>${n}</b><span>${d}</span></li>`).join('')}</ul>
    ${roles.length ? `<div class="spend">${roles.map(([k, v]) => `<div class="spend-row"><span>${esc(ROLE_LABEL[k] || k)}</span><span class="spend-bar"><i style="width:${Math.max(3, (v.cost_usd / max) * 100)}%"></i></span><span class="num">${money.format(v.cost_usd)} · ${nf.format(v.runs)} run${v.runs === 1 ? '' : 's'}</span></div>`).join('')}</div>`
      : '<p class="sub">Claude spend per model appears here after the first runs. Antigravity and OpenCode don’t report tokens; their runs count on the AI team cards.</p>'}
  </div></section>`;
}

function renderLive(main) {
  if (main.dataset.live !== '1') {
    main.dataset.live = '1';
    main.innerHTML = `<div id="lv-metrics"></div>
      <section class="card"><div class="card-head"><h2>${icon('live')}Live flow</h2><span class="sub" id="lv-status"></span></div>
        <div class="card-body"><div class="scene-wrap"><div id="lv-scene"></div><svg id="tokens" class="tokens" aria-hidden="true"></svg></div></div></section>
      <div class="cols"><div class="stack" id="lv-left"></div><div class="stack" id="lv-right"></div></div>
      <div id="lv-dag"></div>`;
  }
  $('#lv-metrics').innerHTML = metricTiles();
  $('#lv-scene').innerHTML = scene();
  $('#tokens').setAttribute('viewBox', `0 0 1000 ${layout().H}`);
  $('#lv-status').innerHTML = `<span class="live-dot"></span> ${streamOk ? 'Live' : 'Reconnecting…'}`;
  const pre = $('#console');
  const stick = !pre || pre.scrollHeight - pre.scrollTop - pre.clientHeight < 40;
  $('#lv-left').innerHTML = consoleCard();
  $('#lv-right').innerHTML = mixCard();
  $('#lv-dag').innerHTML = dagCard();
  const pre2 = $('#console'); if (pre2 && stick) pre2.scrollTop = pre2.scrollHeight;
}

function appendLog(task, text) {
  const cur = (logBuf.get(task) || '') + text;
  logBuf.set(task, cur.length > 30000 ? cur.slice(-30000) : cur);
  if (task !== consoleTask) return;
  const pre = $('#console'); if (!pre) return;
  const stick = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 40;
  pre.textContent = logBuf.get(task);
  if (stick) pre.scrollTop = pre.scrollHeight;
}

// Live stream: events trigger an immediate refresh and a token flight; logs stream into the console.
let streamOk = false;
let refreshTimer = null;
function connectStream() {
  if (!('EventSource' in window)) return;
  const es = new EventSource('/api/stream');
  es.addEventListener('hello', () => { streamOk = true; const s2 = $('#lv-status'); if (s2) s2.innerHTML = '<span class="live-dot"></span> Live'; });
  es.addEventListener('ev', (m) => {
    const e = JSON.parse(m.data);
    flyFor(e);
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => refresh(true), 120);
  });
  es.addEventListener('log', (m) => { const { task, text } = JSON.parse(m.data); appendLog(task, text); });
  es.onerror = () => { streamOk = false; };
}

// Tick the elapsed timers once a second without re-rendering anything.
setInterval(() => {
  for (const el of document.querySelectorAll('[data-since]')) if (el.dataset.since) el.textContent = elapsed(el.dataset.since);
}, 1000);


/* ---------- Settings ---------- */
let CFG = null;
const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(v) === String(cur ?? '') ? 'selected' : ''}>${esc(label)}</option>`;
const copyBtn = (text) => `<button type="button" class="btn sm ghost" data-copy="${esc(text)}">${icon('copy')}Copy</button>`;

function signInCmd(w) {
  if (!w.home) return w.binary || '';
  const sub = w.home.replace(/^~[/\\]/, '');
  return CFG.platform === 'win32'
    ? `set "HOME=%USERPROFILE%\\${sub.replace(/\//g, '\\')}" & set "USERPROFILE=%USERPROFILE%\\${sub.replace(/\//g, '\\')}" & ${w.binary}`
    : `HOME=${w.home} ${w.binary}`;
}

// OpenCode: install, pick a free model, try it. Only on your own projects, never client code.
let OCS = null;
function opencodeBody() {
  if (!OCS) return `${icon('info')}<div>Checking OpenCode…</div>`;
  if (!OCS.installed) return `${icon('alert')}<div><b>OpenCode isn’t installed on this computer.</b> It’s free and installs with npm.<p class="note-actions"><button type="button" class="btn sm primary" data-oc-install>Install OpenCode</button><button type="button" class="linkish" data-oc-check>Check again</button></p></div>`;
  const cur = OCS.models.find((m) => m.id === OCS.current);
  const list = OCS.models.length ? OCS.models : [{ id: OCS.current, policy: 'current' }];
  return `${icon('checkCircle')}<div><b>OpenCode ${esc(OCS.version || '')} is ready.</b> Free models do routine work on your own projects only; client projects always go to Claude Haiku instead.
    <div class="oc-row"><label class="oc-pick">Free model<select data-oc-model>${list.map((m) => `<option value="${esc(m.id)}" ${m.id === OCS.current ? 'selected' : ''}>${esc(m.id.replace(/^opencode\//, ''))}: ${esc(m.policy)}</option>`).join('')}</select></label>
    <button type="button" class="btn sm soft" data-oc-try>Try it</button></div>
    ${!cur && OCS.models.length ? '<p class="warn">Your saved model isn’t in the free list any more. Pick one above.</p>' : ''}
    <p class="sub" id="oc-out">Zero-retention models keep nothing and don’t train on your code. Free models come and go; this list is read live from OpenCode.</p></div>`;
}
async function loadOpenCode() {
  try { OCS = await api('/api/opencode'); } catch { OCS = { installed: false, models: [] }; }
  const el = $('#opencode-note'); if (el) { el.innerHTML = opencodeBody(); el.classList.toggle('ok', !!OCS.installed); }
}

// Accounts that work in their own Antigravity IDE window (one Google login per window).
function ideNote(p, w, cap) {
  const st = IDE?.find((x) => x.worker === w.name) || {};
  const projects = CFG.projects.filter((x) => String(x.google_account || '').toUpperCase() === w.account);
  const flag = `--user-data-dir="%USERPROFILE%\\.ag-profiles\\${w.account}"`;
  const queue = [st.waiting && `${st.waiting} waiting`, st.in_progress && `${st.in_progress} in progress`, st.checking && `${st.checking} being checked`].filter(Boolean).join(', ');
  return `<div class="feed-note ok">${icon('layers')}<div><b>Works in its own Antigravity IDE window.</b> ${queue ? `Queue: ${esc(queue)}.` : 'Queue is empty.'}
      ${projects.length ? `Projects: ${projects.map((x) => esc(x.name)).join(', ')}.` : 'No projects use this account yet: pick it under Projects.'}
      <details class="sub manual"><summary>Set up this window (once)</summary>
        <ol class="steps">
          <li>Copy your Antigravity IDE shortcut, name it “Antigravity ${esc(w.account)}”, and in <b>Properties → Target</b> add this after the closing quote:<div class="cmdline"><code>${esc(flag)}</code>${copyBtn(flag)}</div></li>
          <li>Open it and sign in with Google account ${esc(w.account)}. Your other windows keep their own sign-in.</li>
          <li>Under Projects, press <b>Add to IDE ${esc(w.account)}</b> on each of its projects, open the project folder in this window, and tell the agent: <i>work through my Command Centre queue</i>.</li>
        </ol></details>
      <span class="inline-usage" data-usage="${esc(p.id)}"><button type="button" class="set-usage" data-set-usage="${esc(p.id)}">${cap.used_pct === null || cap.used_pct === undefined ? 'Set usage from /usage' : `Update usage (${nf.format(cap.used_pct)}% used)`}</button></span></div></div>`;
}

// One note for Claude: live numbers when on, one button when off.
function claudeUsageNote(cap) {
  const g = CFG.claude_guard || {};
  if (!CFG.claude_statusline) {
    return `<div class="feed-note" id="statusline-note">${icon('info')}<div><b>Live usage is off.</b> Turn it on so the dashboard sees your Claude limits and background runs pause before the last ${g.reserve_pct ?? 30}% of your week.
      <p class="note-actions"><button type="button" class="btn sm primary" data-statusline>Turn on live usage</button></p></div></div>`;
  }
  const nums = cap.source === 'claude-code'
    ? `${typeof cap.five_hour_pct === 'number' ? `5-hour ${Math.round(cap.five_hour_pct)}%, ` : ''}week ${Math.round(cap.used_pct)}% used, updated ${ago(cap.reported_at)}.`
    : 'On. Numbers appear after you next use Claude Code (they come from its status line).';
  return `<div class="feed-note ${g.paused ? '' : 'ok'}">${icon(g.paused ? 'alert' : 'checkCircle')}<div><b>Live usage:</b> ${esc(nums)}
    ${g.paused ? `<br>Background runs are paused: ${esc(g.reason)}.` : `<br><span class="sub">Background runs pause before the last ${g.reserve_pct}% of your week.</span>`}</div></div>`;
}

// Sign-in state from /api/accounts, filled in after the page renders.
let ACCTS = null;
let IDE = null;
function connectBlock(id, label) {
  const st = ACCTS?.find((a) => a.id === id);
  if (st?.signed_in === true) {
    return `<div class="connect done" data-acct="${esc(id)}" data-label="${esc(label)}"><span class="connect-state">${icon('checkCircle')}Signed in${st.last_ok ? `, last run ${ago(st.last_ok)}` : ''}.</span>
      <button type="button" class="linkish" data-connect="${esc(id)}">Switch account</button></div>`;
  }
  const text = !st ? 'Checking sign-in…' : st.detail || (st.signed_in === false ? 'Not signed in yet.' : 'Signed in once; confirmed after its first run.');
  const btn = st?.missing ? `Install and connect` : `Connect ${label}`;
  return `<div class="connect" data-acct="${esc(id)}" data-label="${esc(label)}"><span class="connect-state">${icon(st?.signed_in === false ? 'alert' : 'info')}${esc(text)}</span>
    ${!st ? '' : st.signed_in === null ? `<button type="button" class="linkish" data-connect="${esc(id)}">Sign in again</button>` : `<button type="button" class="btn sm primary" data-connect="${esc(id)}">${esc(btn)}</button>`}</div>`;
}

function poolForm(p) {
  const a = agent(p.id);
  const cap = S.capacity.find((c) => c.id === p.id) || {};
  const w = CFG.workers.find((x) => x.pool === p.id && x.home);
  const isClaude = p.id === 'claude';
  const ideW = CFG.workers.find((x) => x.pool === p.id && x.kind === 'ide' && Object.values(CFG.google_accounts || {}).includes(x.name));
  const reset = p.weekly_reset
    ? `<label>Weekly reset<span class="pair"><select name="day">${DAYS.map(([v, l]) => opt(v, l, p.weekly_reset.day)).join('')}</select><input name="time" type="time" value="${esc(p.weekly_reset.time)}"></span></label>`
    : `<label>Reset<span class="ro">${p.monthly_reset_day ? `Monthly, on day ${p.monthly_reset_day}` : 'No reset window'}</span></label>`;
  const feed = isClaude ? `${claudeUsageNote(cap)}${connectBlock('claude', 'Claude')}`
    : ideW ? ideNote(p, ideW, cap)
    : p.id === 'opencode-free' ? `<div class="feed-note" id="opencode-note">${opencodeBody()}</div>`
    : p.id.startsWith('antigravity') ? `<div class="feed-note">${icon('info')}<div><b>Usage is typed in.</b> Google offers no official way for other apps to read Antigravity quota, and the tools that do it reuse your login, which Google's terms forbid. Glance at <code>/usage</code> in Antigravity and record it here:
        <span class="inline-usage" data-usage="${esc(p.id)}"><button type="button" class="set-usage" data-set-usage="${esc(p.id)}">${cap.used_pct === null || cap.used_pct === undefined ? 'Set usage' : `Update usage (${nf.format(cap.used_pct)}% used)`}</button></span>
        </div></div>${w ? `${connectBlock(w.name, p.label)}<details class="sub manual"><summary>Signing in over SSH instead?</summary><div class="cmdline"><code>${esc(signInCmd(w))}</code>${copyBtn(signInCmd(w))}</div></details>` : ''}`
    : '';
  return `<form class="set-row" data-form="pool" data-id="${esc(p.id)}">
    <div class="set-who"><span class="avatar" style="--a:${a.color}">${esc(a.short)}</span><div><b>${esc(p.label)}</b><span class="sub">${esc(a.role)}</span></div></div>
    <div class="form-grid">
      ${reset}
      <label>Ends on<input name="expires" type="date" value="${esc(p.expires || '')}"></label>
      <label>Parallel runs<input name="max_parallel" type="number" min="1" max="4" inputmode="numeric" value="${esc(p.max_parallel ?? 1)}"></label>
      <label>Pause between runs (s)<input name="min_gap_seconds" type="number" min="0" max="3600" inputmode="numeric" value="${esc(p.min_gap_seconds ?? 0)}"></label>
    </div>
    ${feed}
    <div class="set-actions"><button class="btn sm primary" type="submit">Save</button></div>
  </form>`;
}

const acctKind = (a) => { const w = CFG.workers.find((x) => x.name === CFG.google_accounts?.[String(a || '').toUpperCase()]); return w ? (w.kind === 'ide' ? 'ide' : 'cli') : null; };

function projectForm(p, isNew = false) {
  const workers = CFG.workers.filter((w) => !['claude-reviewer', 'claude-triage'].includes(w.name));
  return `<details class="proj-edit" ${isNew ? '' : ''}><summary>${isNew ? `${icon('sparkles')}<b>Add a project</b>` : `<span class="avatar sm" style="--a:hsl(${[...p.slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)} 70% 52%)">${esc(p.name.split(/[\s/]+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase())}</span><b>${esc(p.name)}</b><span class="tag">${p.data_class === 'client' ? 'Client' : p.data_class === 'own' ? 'Yours' : 'Public'}</span>${p.repo ? '' : '<span class="tag warnish">No repo path</span>'}${p.google_account ? `<span class="tag">Account ${esc(p.google_account)}</span>` : ''}`}${icon('chevron', 'i chev')}</summary>
    <form data-form="${isNew ? 'new-project' : 'project'}" data-id="${isNew ? '' : esc(p.slug)}" class="form-grid wide">
      <label>Name<input name="name" required maxlength="80" value="${esc(p.name || '')}"></label>
      <label>Data<select name="data_class">${[['client', 'Client (MCM): never free models'], ['own', 'Yours'], ['public', 'Public / open source']].map(([v, l]) => opt(v, l, p.data_class || 'own')).join('')}</select></label>
      ${isNew ? '' : `<label>Status<select name="status">${[['active', 'Active'], ['paused', 'Paused'], ['archived', 'Archived']].map(([v, l]) => opt(v, l, p.status)).join('')}</select></label>`}
      <label>Priority<select name="priority">${[[1, 'High'], [2, 'Normal'], [3, 'Low']].map(([v, l]) => opt(v, l, p.priority ?? 2)).join('')}</select></label>
      <label class="span2">Repo path on this machine<input name="repo" placeholder="${CFG.platform === 'win32' ? 'C:\\Users\\you\\code\\project' : '/home/you/code/project'}" value="${esc(p.repo || '')}"></label>
      <label>Works in<input name="works_in" value="${esc(p.works_in || 'Antigravity IDE')}"></label>
      <label>Google account<select name="google_account">${[['', 'None'], ...['A', 'B', 'C'].map((a) => [a, `Account ${a}${acctKind(a) === 'ide' ? ' (IDE window)' : acctKind(a) === 'cli' ? ' (automatic)' : ''}`])].map(([v, l]) => opt(v, l, p.google_account)).join('')}</select></label>
      ${!isNew && acctKind(p.google_account) === 'ide' ? `<div class="span2 ide-link">${icon('layers')}<span>Antigravity work for this project waits for your IDE ${esc(String(p.google_account).toUpperCase())} window.</span><button type="button" class="btn sm soft" data-ide-connect="${esc(p.slug)}" ${p.repo ? '' : 'disabled title="Set the repo folder first"'}>Add to IDE ${esc(String(p.google_account).toUpperCase())}</button></div>` : ''}
      <label>Default worker<select name="default_worker">${workers.map((w) => opt(w.name, `${w.name}${w.model ? ` (${w.model})` : ''}`, p.default_worker || 'antigravity-a')).join('')}</select></label>
      <label class="span2">Checks after each task (one command per line)<textarea name="checks" rows="2" placeholder="npm test">${esc((p.checks || []).join('\n'))}</textarea></label>
      ${isNew ? '' : `<label class="span2">Next milestone<input name="next_milestone" value="${esc(p.next_milestone || '')}"></label>`}
      <div class="set-actions span2"><button class="btn sm primary" type="submit">${isNew ? 'Add project' : 'Save project'}</button></div>
    </form></details>`;
}

function renderSettings() {
  const main = $('#main');
  const L = CFG.loop || {};
  main.innerHTML = `
    <section class="card"><div class="card-head"><h2>${icon('team')}Subscriptions</h2></div><div class="card-body set-list">${CFG.pools.filter((p) => p.id !== 'human').map(poolForm).join('')}</div></section>
    <div class="cols">
      <div class="stack">
        <section class="card"><div class="card-head"><h2>${icon('folder')}Projects</h2></div><div class="card-body">${CFG.projects.map((p) => projectForm(p)).join('')}${projectForm({}, true)}</div></section>
      </div>
      <div class="stack">
        <section class="card"><div class="card-head"><h2>${icon('zap')}Automation</h2></div><div class="card-body">
          <form data-form="settings" class="form-grid">
            <label class="span2">Your name (greeting)<input name="owner" maxlength="40" value="${esc(CFG.owner)}"></label>
            <label class="span2">How Opus plans your hints<select name="planner_mode">${opt('interactive', 'In my Claude Code session (uses my plan limits)', CFG.planner.mode)}${opt('headless', 'Right away in the background (uses my Pro limits)', CFG.planner.mode)}</select></label>
            <label class="check span2"><input type="checkbox" name="review" ${L.review !== false ? 'checked' : ''}><span>Sonnet reviews every finished run</span></label>
            <label class="check span2"><input type="checkbox" name="triage" ${L.triage ? 'checked' : ''}><span>Haiku explains failures</span></label>
            <label>Automatic fixes<select name="max_fix_attempts">${[0, 1, 2].map((n) => opt(n, n === 0 ? 'None' : `${n} per task`, L.max_fix_attempts ?? 1)).join('')}</select></label>
            <label>Keep for my own Claude use (% of week)<input name="claude_reserve_pct" type="number" min="0" max="90" step="5" inputmode="numeric" value="${esc(CFG.claude_guard?.reserve_pct ?? 30)}"></label>
            <div class="set-actions span2"><button class="btn sm primary" type="submit">Save</button></div>
          </form></div></section>
        <section class="card"><div class="card-head"><h2>${icon('terminal')}Tools on this machine</h2><button type="button" class="btn sm soft" data-check-tools>Check now</button></div><div class="card-body" id="tools-out"><p class="sub">Checks that claude, agy and opencode are installed. Runs only <code>--version</code>: no quota used.</p></div></section>
        <section class="card"><div class="card-head"><h2>${icon('phone')}Phone and security</h2></div><div class="card-body">
          <ul class="checks">
            <li>${icon(CFG.phone.telegram ? 'checkCircle' : 'info')}<span>${CFG.phone.telegram ? 'Telegram bot is on.' : 'Telegram bot is off. Add TELEGRAM_BOT_TOKEN and TELEGRAM_OWNER_ID to the .env file, then restart.'} <button type="button" class="linkish" data-tg-test>Test Telegram</button></span></li>
            <li id="tg-out" class="steps" hidden></li>
            <li>${icon(CFG.phone.web_token ? 'checkCircle' : 'info')}<span>${CFG.phone.web_token ? 'Dashboard sign-in token is set.' : 'No dashboard token. Fine on this machine only; set CC_WEB_TOKEN in .env before opening it to your phone.'}</span></li>
            <li>${icon('shield')}<span>Secrets live only in <code>.env</code> on this machine. This page never shows or stores them.</span></li>
          </ul></div></section>
        <section class="card"><div class="card-head"><h2>${icon('shield')}Rules this setup follows</h2></div><div class="card-body">
          <ul class="checks rules">
            <li>${icon('checkCircle')}<span>Claude runs only through the official <code>claude</code> program, signed in by you. Nothing reads or reuses your Claude login. <a href="https://code.claude.com/docs/en/legal-and-compliance" target="_blank" rel="noopener">Anthropic’s rules</a></span></li>
            <li>${icon('checkCircle')}<span>Claude usage comes from Claude Code’s own status line, its documented way to share it. <a href="https://code.claude.com/docs/en/statusline" target="_blank" rel="noopener">Docs</a></span></li>
            <li>${icon('checkCircle')}<span>Antigravity runs only as the official <code>agy</code> program in its documented headless mode. Nothing touches your Google login or Google’s servers directly. <a href="https://antigravity.google/docs/cli/headless" target="_blank" rel="noopener">Docs</a></span></li>
            <li>${icon('checkCircle')}<span>Every run is approved by you, one at a time per account, with a pause between runs: personal use, not a background farm.</span></li>
            <li>${icon('checkCircle')}<span>Client code never goes to free models, which may keep data for training.</span></li>
          </ul></div></section>
      </div>
    </div>`;
}

async function loadSettings() {
  try { [CFG, IDE] = await Promise.all([api('/api/config'), api('/api/ide').then((r) => r.windows).catch(() => null)]); if (view() === 'settings') renderSettings(); } catch (e) { say(e.message, 'warn'); }
  loadAccounts();
  loadOpenCode();
}

// After Connect, re-check every 10 s for 3 minutes so the page flips to "Signed in" by itself.
let watchTimer = null;
function watchAccounts() {
  clearInterval(watchTimer);
  let n = 0;
  watchTimer = setInterval(() => { if (++n > 18 || view() !== 'settings') clearInterval(watchTimer); else loadAccounts(); }, 10000);
}

// Sign-in checks take a few seconds (they ask claude), so they fill in after the page shows.
async function loadAccounts() {
  try { ACCTS = (await api('/api/accounts')).accounts; } catch { return; }
  if (view() !== 'settings') return;
  for (const el of document.querySelectorAll('[data-acct]')) {
    el.outerHTML = connectBlock(el.dataset.acct, el.dataset.label);
  }
}

function formValues(f) {
  const v = Object.fromEntries(new FormData(f).entries());
  for (const c of f.querySelectorAll('input[type=checkbox]')) v[c.name] = c.checked;
  return v;
}

async function saveForm(f) {
  const v = formValues(f);
  const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
  try {
    if (f.dataset.form === 'pool') {
      const body = { expires: v.expires || '', max_parallel: v.max_parallel, min_gap_seconds: v.min_gap_seconds };
      if (v.day) body.weekly_reset = { day: v.day, time: v.time };
      await api(`/api/config/pool/${f.dataset.id}`, { method: 'PUT', body: JSON.stringify(body) });
    } else if (f.dataset.form === 'project' || f.dataset.form === 'new-project') {
      const body = { ...v, checks: String(v.checks || '').split('\n'), priority: Number(v.priority) };
      if (f.dataset.form === 'project') await api(`/api/config/project/${f.dataset.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await api('/api/config/project', { method: 'POST', body: JSON.stringify(body) });
    } else if (f.dataset.form === 'settings') {
      await api('/api/config/settings', { method: 'PUT', body: JSON.stringify({ ...v, max_fix_attempts: Number(v.max_fix_attempts), claude_reserve_pct: Number(v.claude_reserve_pct) }) });
    }
    say('Saved.', 'ok');
    await refresh(true);
    await loadSettings();
  } catch (e) { say(e.message, 'warn'); }
  if (btn) btn.disabled = false;
}

/* ---------- Detail drawer ---------- */
const dlg = $('#detail');
function openDetail(id) {
  const t = S?.tasks.find((x) => x.id === id);
  if (!t) { closeDetail(); return; }
  const a = agent(t.pool);
  const deps = (t.depends_on || []).map((d) => { const x = S.tasks.find((y) => y.id === d); return `${d} (${x ? STATUS[x.status].label.toLowerCase() : 'unknown'})`; }).join(', ');
  const blocks = S.tasks.filter((x) => (x.depends_on || []).includes(t.id)).map((x) => x.id).join(', ');
  $('#detail-body').innerHTML = `
    <div class="detail-head"><div>${pill(t.status)}<h3 id="detail-title">${esc(t.title)}</h3><p class="sub">${t.id} · ${esc(projectName(t.project))}</p></div>
      <button type="button" class="icon-btn" data-act="close" aria-label="Close details">${icon('x')}</button></div>
    ${t.status === 'proposed' && t.needs_second_yes ? `<p class="warn">This touches ${esc((t.destructive || []).join(', '))}. Press and hold to run it.</p>` : ''}
    ${t.note ? `<p class="brief">${esc(t.note)}</p>` : ''}
    <dl class="facts">
      <dt>Assigned to</dt><dd><span class="tag"><span class="sw" style="--a:${a.color}"></span>${esc(a.name)}</span> ${esc(t.worker)}</dd>
      <dt>Budget</dt><dd>${nf.format(t.budget.turns)} turns, ${nf.format(t.budget.minutes)} min</dd>
      <dt>Risk</dt><dd>${esc(t.risk)}</dd>
      ${deps ? `<dt>Runs after</dt><dd>${esc(deps)}</dd>` : ''}${blocks ? `<dt>Unblocks</dt><dd>${esc(blocks)}</dd>` : ''}
      ${t.run?.branch ? `<dt>Branch</dt><dd translate="no">${esc(t.run.branch)}</dd>` : ''}
      ${t.run?.checks?.length ? `<dt>Checks</dt><dd>${t.run.checks.map((c) => `${esc(c.cmd)}: ${c.ok ? 'passed' : 'failed'}`).join('<br>')}</dd>` : ''}
    </dl>
    <div><p class="section-label">Done when</p><ul class="checks">${t.acceptance.map((x) => `<li>${icon('checkCircle')}<span>${esc(x)}</span></li>`).join('')}</ul></div>
    ${t.body ? `<div><p class="section-label">Brief for ${esc(a.name)}</p><p class="brief">${esc(t.body)}</p></div>` : ''}
    <pre class="log" id="log" hidden></pre>
    <div class="detail-actions">${actions(t, '')}${t.run?.log ? `<button type="button" class="btn ghost" data-act="log" data-id="${t.id}">${icon('terminal')}View log</button>` : ''}</div>`;
  if (!dlg.open) {
    dlg.showModal(); dlg.style.transform = '';
    if (reduceMotion.matches) dlg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
    else dlg.animate([{ transform: phone.matches ? 'translateY(100%)' : 'translateX(100%)' }, { transform: 'none' }], { duration: phone.matches ? 500 : 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  }
}
let closing = false;
async function closeDetail(from = 0) {
  if (!dlg.open || closing) return;
  closing = true;
  const to = phone.matches ? 'translateY(100%)' : 'translateX(100%)';
  const start = phone.matches ? `translateY(${from}px)` : 'none';
  const anim = reduceMotion.matches ? dlg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' })
    : dlg.animate([{ transform: start }, { transform: to }], { duration: 260, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
  await anim.finished.catch(() => {});
  dlg.close(); anim.cancel(); dlg.style.transform = ''; closing = false;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}
function syncHash() {
  const id = /^#(T\d+)$/.exec(location.hash)?.[1];
  if (id) openDetail(id); else closeDetail();
}
dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); closeDetail(); });
dlg.addEventListener('click', (ev) => { if (ev.target === dlg) closeDetail(); });

// Phone sheet: 1:1 drag, rubber-band upward, dismiss on distance or flick.
let drag = null;
dlg.addEventListener('pointerdown', (ev) => {
  if (!phone.matches || drag || ev.target.closest('button, a') || !ev.target.closest('.grabber, .detail-head')) return;
  drag = { id: ev.pointerId, y0: ev.clientY, t0: performance.now(), dy: 0 };
  dlg.setPointerCapture(ev.pointerId);
});
dlg.addEventListener('pointermove', (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  const raw = ev.clientY - drag.y0;
  drag.dy = raw >= 0 ? raw : raw * 0.2;
  dlg.style.transform = `translateY(${drag.dy}px)`;
});
const endDrag = (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  const { dy, t0 } = drag; drag = null;
  const v = Math.abs(dy) / Math.max(1, performance.now() - t0);
  if (dy > dlg.offsetHeight * 0.3 || (dy > 10 && v > 0.11)) { closeDetail(dy); return; }
  dlg.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  dlg.style.transform = '';
};
dlg.addEventListener('pointerup', endDrag);
dlg.addEventListener('pointercancel', endDrag);

/* ---------- Actions ---------- */
const armed = new Map();
async function runAction(el, id, act) {
  el.disabled = true;
  try {
    const r = await api(`/api/tasks/${id}/${act}`, { method: 'POST' });
    const ok = /^(Approved|Dropped|T\d+ (done|is back))/.test(r.text);
    say(r.text, ok ? 'ok' : 'info');
    const row = el.closest('.row-item');
    if (row && ok) { row.classList.add('leaving-row'); await new Promise((res) => setTimeout(res, reduceMotion.matches ? 0 : 180)); }
    if (el.closest('dialog')) closeDetail();
  } catch (e) { say(e.message, 'warn'); el.disabled = false; }
  refresh(true);
}

document.addEventListener('click', async (ev) => {
  const nav = ev.target.closest('a[href^="?view="]');
  if (nav && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && ev.button === 0) {
    ev.preventDefault();
    history.pushState(null, '', nav.getAttribute('href'));
    seen.clear(); firstRender = true; render();
    $('#main').focus({ preventScroll: true }); window.scrollTo({ top: 0 });
    return;
  }
  const cp = ev.target.closest('[data-copy]');
  if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); say('Copied. Paste it into a terminal on that machine.', 'ok'); } catch { say('Couldn’t copy; select the text and copy it yourself.', 'warn'); } return; }
  if (ev.target.closest('[data-oc-install]')) {
    try { const r = await api('/api/opencode/install', { method: 'POST' }); say(r.message, 'ok'); } catch (e) { say(e.message, 'warn'); }
    return;
  }
  if (ev.target.closest('[data-oc-check]')) { OCS = null; $('#opencode-note').innerHTML = opencodeBody(); await loadOpenCode(); return; }
  const tg = ev.target.closest('[data-tg-test]');
  if (tg) {
    const out = $('#tg-out'); out.hidden = false; out.textContent = 'Checking…'; tg.disabled = true;
    try { const r = await api('/api/telegram/test', { method: 'POST' }); out.innerHTML = r.lines.map((l) => esc(l)).join('<br>'); } catch (e) { out.textContent = e.message; }
    tg.disabled = false; return;
  }
  const tr = ev.target.closest('[data-oc-try]');
  if (tr) {
    const model = $('[data-oc-model]')?.value;
    tr.disabled = true; $('#oc-out').textContent = `Asking ${model.replace(/^opencode\//, '')} to reply… (up to 2 minutes)`;
    try { const r = await api('/api/opencode/try', { method: 'POST', body: JSON.stringify({ model }) }); $('#oc-out').textContent = r.ok ? 'It answered. This model works.' : `No good answer: ${r.text || 'nothing came back'}`; } catch (e) { $('#oc-out').textContent = e.message; }
    tr.disabled = false; return;
  }
  const ic = ev.target.closest('[data-ide-connect]');
  if (ic) {
    ic.disabled = true;
    try { const r = await api(`/api/ide/connect/${ic.dataset.ideConnect}`, { method: 'POST' }); say(r.message, 'ok'); ic.textContent = 'Added'; } catch (e) { say(e.message, 'warn'); ic.disabled = false; }
    return;
  }
  const cn = ev.target.closest('[data-connect]');
  if (cn) {
    cn.disabled = true;
    try { const r = await api(`/api/accounts/${cn.dataset.connect}/connect`, { method: 'POST' }); say(r.message, 'ok'); watchAccounts(); } catch (e) { say(e.message, 'warn'); }
    cn.disabled = false; return;
  }
  const sl = ev.target.closest('[data-statusline]');
  if (sl) {
    sl.disabled = true;
    try {
      const r = await api('/api/setup/statusline', { method: 'POST', body: JSON.stringify({ keep_mine: sl.dataset.statusline === 'keep' }) });
      say(r.message, 'ok'); CFG = await api('/api/config'); renderSettings(); loadAccounts();
    } catch (e) {
      sl.disabled = false;
      if (/own Claude status line/.test(e.message)) {
        $('#statusline-note .note-actions').innerHTML = `<span class="sub">You already have your own Claude status line. Keep it as it is and add usage reporting alongside?</span> <button type="button" class="btn sm primary" data-statusline="keep">Keep mine and turn on</button>`;
      } else say(e.message, 'warn');
    }
    return;
  }
  if (ev.target.closest('[data-check-tools]')) {
    const out = $('#tools-out'); out.innerHTML = '<p class="sub">Checking…</p>';
    try {
      const r = await api('/api/config/check-tools', { method: 'POST' });
      out.innerHTML = `<ul class="checks">${r.tools.map((t) => `<li>${icon(t.found ? 'checkCircle' : 'alert')}<span><b>${esc(t.bin)}</b> ${t.found ? esc(t.version || 'installed') : esc(t.error || 'not working')}</span></li>`).join('')}
        ${r.profiles.map((p) => `<li>${icon(p.used ? 'checkCircle' : 'info')}<span><b>${esc(p.worker)}</b> ${p.used ? 'profile folder in use' : 'not signed in yet: press Connect under Subscriptions'}</span></li>`).join('')}</ul>`;
    } catch (e) { out.innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
    return;
  }
  const ct = ev.target.closest('[data-console]');
  if (ct) {
    consoleTask = ct.dataset.console;
    if (!logBuf.has(consoleTask)) { try { const r = await api(`/api/tasks/${consoleTask}/log`); logBuf.set(consoleTask, r.text); } catch { /* stream will fill it */ } }
    renderLive($('#main'));
    return;
  }
  const chip = ev.target.closest('[data-chip]');
  if (chip) { submitText(chip.dataset.chip); return; }
  const su = ev.target.closest('[data-set-usage]');
  if (su) {
    const pool = su.dataset.setUsage;
    su.parentElement.innerHTML = `<form class="usage-form" data-usage-form="${esc(pool)}"><label class="sr-only" for="u-${esc(pool)}">Percent used</label><input id="u-${esc(pool)}" type="number" inputmode="numeric" min="0" max="100" placeholder="% used" required><button class="btn sm soft" type="submit">Save</button></form>`;
    $(`#u-${CSS.escape(pool)}`).focus();
    return;
  }
  const el = ev.target.closest('[data-act]');
  if (!el || !el.dataset.act) return;
  const { act, id } = el.dataset;
  if (act === 'open') { location.hash = id; return; }
  if (act === 'close') { closeDetail(); return; }
  if (act === 'log') { const r = await api(`/api/tasks/${id}/log`); const pre = $('#log'); pre.textContent = r.text; pre.hidden = false; pre.scrollIntoView({ block: 'nearest' }); return; }
  if (act === 'drop' && armed.get(id) !== el) {
    armed.set(id, el); el.textContent = 'Confirm drop'; el.classList.add('armed');
    setTimeout(() => { if (armed.get(id) === el) { armed.delete(id); el.textContent = 'Drop'; el.classList.remove('armed'); } }, 4000);
    return;
  }
  armed.delete(id);
  runAction(el, id, act);
});

async function submitText(text) {
  try { const r = await command(text); say(r.text); } catch (e) { say(e.message, 'warn'); }
  refresh(true);
}
document.addEventListener('submit', async (ev) => {
  if (ev.target.id === 'cmd') {
    ev.preventDefault();
    const input = $('#cmd-input'); const text = input.value.trim();
    if (!text) { input.focus(); return; }
    const btn = ev.submitter; if (btn) btn.disabled = true;
    input.value = '';
    await submitText(text);
    if (btn) btn.disabled = false;
  } else if (ev.target.dataset.usageForm) {
    ev.preventDefault();
    const pool = ev.target.dataset.usageForm; const v = ev.target.querySelector('input').value;
    await submitText(`usage ${pool} ${v}`);
    if (view() === 'settings') loadSettings();
  } else if (ev.target.dataset.form) {
    ev.preventDefault();
    saveForm(ev.target);
  }
});

$('#pause').addEventListener('click', () => submitText(S?.paused ? 'resume' : 'pause'));

// Hold to run
let hold = null;
function startHold(el) {
  if (hold || el.disabled) return;
  el.classList.add('holding');
  hold = { el, timer: setTimeout(() => { hold = null; el.classList.remove('holding'); runAction(el, el.dataset.id, 'yes'); }, reduceMotion.matches ? 600 : HOLD_MS) };
}
function cancelHold() { if (!hold) return; clearTimeout(hold.timer); hold.el.classList.remove('holding'); hold = null; }
document.addEventListener('pointerdown', (ev) => { const el = ev.target.closest('[data-hold]'); if (!el || ev.button > 0) return; el.setPointerCapture?.(ev.pointerId); startHold(el); });
['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, cancelHold));
document.addEventListener('keydown', (ev) => { const el = ev.target.closest?.('[data-hold]'); if (el && (ev.key === 'Enter' || ev.key === ' ') && !ev.repeat) { ev.preventDefault(); startHold(el); } });
document.addEventListener('keyup', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') cancelHold(); });
document.addEventListener('click', (ev) => { const el = ev.target.closest('[data-hold]'); if (el && !el.disabled && ev.detail > 0 && !hold) say('This one deploys, pushes or deletes something. Press and hold the button to run it.', 'warn'); });

window.addEventListener('popstate', () => { seen.clear(); firstRender = true; render(); });
window.addEventListener('hashchange', syncHash);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
refresh(true).then(syncHash);
connectStream();
setInterval(refresh, 10000); // safety net; the stream does the real-time work

// Picking an OpenCode model saves it straight away.
document.addEventListener('change', async (ev) => {
  const sel = ev.target.closest('[data-oc-model]');
  if (!sel) return;
  try { await api('/api/opencode/model', { method: 'PUT', body: JSON.stringify({ model: sel.value }) }); OCS.current = sel.value; say(`OpenCode now uses ${sel.value.replace(/^opencode\//, '')}.`, 'ok'); } catch (e) { say(e.message, 'warn'); }
});
