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
  'claude-sdk': { short: 'SDK', color: '#e8590c', name: 'Claude Agent SDK', role: 'Headless runs and planning' },
  'antigravity-a': { short: 'A', color: '#4f6bff', name: 'Antigravity A', role: 'Main coder' },
  'antigravity-b': { short: 'B', color: '#8b5cf6', name: 'Antigravity B', role: 'Coder and big reads' },
  'antigravity-c': { short: 'C', color: '#06b6d4', name: 'Antigravity C', role: 'Research and coding' },
  'opencode-free': { short: 'OC', color: '#10b981', name: 'OpenCode free', role: 'Tests, docs, boilerplate' },
  human: { short: 'You', color: '#f43f5e', name: 'You', role: 'Deep Research, NotebookLM, Veo' },
};
const agent = (pool) => AGENTS[pool] || { short: '?', color: '#64748b', name: pool, role: '' };

const VIEWS = [
  ['overview', 'Overview', 'home'],
  ['tasks', 'Tasks', 'tasks'],
  ['team', 'AI team', 'team'],
  ['projects', 'Projects', 'folder'],
  ['activity', 'Activity', 'activity'],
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
  if (!r.ok) throw new Error(`The server answered ${r.status}. Check that “cc up” is still running.`);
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
  const left = known ? 100 - p.used_pct : 0;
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
      ${human ? '' : `<span data-usage="${esc(p.id)}"><button type="button" class="set-usage" data-set-usage="${esc(p.id)}">${p.used_pct === null ? 'Set usage' : `Update usage (${nf.format(p.used_pct)}% used)`}</button></span>`}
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
  if (v === 'overview') {
    main.innerHTML = `${composer()}${kpis()}<div class="cols"><div class="stack">${needsCard()}${activityCard(6)}</div><div class="stack">${teamCard()}</div></div>${pipelineCard()}`;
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
  $('#tabbar').innerHTML = VIEWS.map(([k, l, i]) => link(k, l === 'AI team' ? 'Team' : l, i)).join('');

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
  if (!el) return;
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
setInterval(refresh, 5000);
