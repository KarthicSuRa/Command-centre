const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const STATIONS = [
  ['proposed', 'Proposed'], ['approved', 'Approved'], ['running', 'Running'], ['review', 'Review'], ['done', 'Done'],
];
const STATUS_WORDS = {
  proposed: 'Waiting for your go', approved: 'Approved, queued', running: 'Running', review: 'Ready to review',
  needs_input: 'Needs your answer', failed: 'Failed', done: 'Done', dropped: 'Dropped',
};
// Held tasks wait at the Running station behind a red signal.
const stationOf = (s) => (s === 'needs_input' || s === 'failed' ? 'running' : s);

const fmtNum = new Intl.NumberFormat();
const fmtReset = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });

let S = null;
let lastJson = '';
let firstRender = true;
const seen = new Set(); // "ask:T12" / "train:T12" already on screen once
const isNew = (key) => {
  const fresh = !seen.has(key);
  seen.add(key);
  return fresh && !firstRender ? 'is-new' : '';
};
const HOLD_MS = 1200;
const phone = window.matchMedia('(max-width: 760px)');

async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { 'content-type': 'application/json' }, ...opts });
  if (r.status === 401) throw new Error('This device isn’t signed in. Open the dashboard once with ?token=YOUR_TOKEN.');
  if (!r.ok) throw new Error(`The server answered ${r.status}. Check that “cc up” is running.`);
  return r.json();
}

// Toasts enter from the bottom and leave the same way. At most three on screen.
function say(text) {
  if (!text) return;
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  box.append(t);
  while (box.children.length > 3) box.firstElementChild.remove();
  const leave = () => {
    t.classList.add('leaving');
    t.addEventListener('transitionend', () => t.remove(), { once: true });
    setTimeout(() => t.remove(), 400);
  };
  let timer = setTimeout(leave, 5000);
  // Don't let it vanish while being read.
  t.addEventListener('pointerenter', () => clearTimeout(timer));
  t.addEventListener('pointerleave', () => { timer = setTimeout(leave, 2000); });
}

function ago(iso) {
  if (!iso) return '';
  const s = Math.round((new Date(iso) - Date.now()) / 1000);
  const a = Math.abs(s);
  if (a < 60) return rtf.format(0, 'second').replace(/^in /, '');
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
}

const laneName = (p) => (p.id === 'human' ? 'You' : p.label.replace(/^Antigravity, Google account /, 'Antigravity '));
const projectName = (slug) => S.projects.find((p) => p.slug === slug)?.name || slug;
const poolLabel = (id) => S.capacity.find((p) => p.id === id)?.label || id;

const GLYPH = {
  proposed: '<circle cx="6" cy="6" r="3" fill="none" stroke="currentColor" stroke-width="2"/>',
  approved: '<path d="M3 6.2 5.2 8.4 9.2 3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  running: '<path d="M4 2.5 9.5 6 4 9.5z" fill="currentColor"/>',
  review: '<circle cx="6" cy="6" r="2.2" fill="currentColor"/><path d="M1 6c1.5-2.6 3.2-3.8 5-3.8S9.5 3.4 11 6c-1.5 2.6-3.2 3.8-5 3.8S2.5 8.6 1 6z" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  needs_input: '<rect x="5" y="2" width="2" height="5.2" rx="1" fill="currentColor"/><circle cx="6" cy="9.4" r="1.1" fill="currentColor"/>',
  failed: '<path d="M3 3l6 6M9 3 3 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  done: '<path d="M3 6.2 5.2 8.4 9.2 3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};
const glyph = (s) => `<svg viewBox="0 0 12 12" aria-hidden="true" style="color:${s === 'proposed' ? 'var(--signal-ink)' : '#fff'}">${GLYPH[s] || ''}</svg>`;

/* ---------- Waiting for you ---------- */

function actionButtons(t, ctx) {
  const b = (verb, label, cls) => `<button type="button" class="btn small ${cls}" data-act="${verb}" data-id="${t.id}" data-key="${ctx}-${verb}-${t.id}">${label}</button>`;
  switch (t.status) {
    case 'proposed': return (t.needs_second_yes
      ? `<button type="button" class="btn small go hold" data-hold="yes" data-id="${t.id}" data-key="${ctx}-hold-${t.id}" style="--hold:${HOLD_MS}ms" aria-label="Press and hold to run ${t.id}"><span class="fill" aria-hidden="true"></span>Hold to Run</button>`
      : b('go', 'Go', 'go')) + b('drop', 'Drop', 'quiet');
    case 'review': return b('accept', 'Accept', 'go') + b('retry', 'Retry', 'quiet') + b('open', 'Details', 'quiet');
    case 'needs_input': return b('accept', 'Mark Done', 'go') + b('retry', 'Retry', 'quiet') + b('open', 'Details', 'quiet');
    case 'failed': return b('retry', 'Retry', 'go') + b('drop', 'Drop', 'quiet') + b('open', 'Details', 'quiet');
    default: return b('open', 'Details', 'quiet');
  }
}

function askCard(t) {
  const risky = t.needs_second_yes && t.status === 'proposed';
  return `<article class="ask ${risky ? 'risky' : ''} ${isNew(`ask:${t.id}:${t.status}`)}" data-ask="${t.id}" style="--c: var(--s-${t.status})">
    <div class="ask-top"><span class="tid">${t.id}</span><span class="status-tag" style="--c: var(--s-${t.status})">${STATUS_WORDS[t.status]}</span></div>
    <h3>${esc(t.title)}</h3>
    <p class="where">${esc(projectName(t.project))}, by ${esc(t.worker)}</p>
    ${risky ? `<p class="flag">This touches ${esc((t.destructive || []).join(', '))}. Press and hold to run it.</p>` : ''}
    ${t.approval_note ? `<p class="flag">Changed since you approved it. Approve again to run.</p>` : ''}
    ${t.status === 'proposed' ? `<ul>${t.acceptance.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    ${t.note && t.status !== 'proposed' ? `<p class="note">${esc(t.note)}</p>` : ''}
    <div class="actions">${actionButtons(t, 'w')}</div>
  </article>`;
}

function renderWaiting() {
  const order = { proposed: 0, needs_input: 1, review: 2, failed: 3 };
  const xs = S.tasks.filter((t) => t.status in order)
    .sort((a, b) => order[a.status] - order[b.status] || a.priority - b.priority || Number(a.id.slice(1)) - Number(b.id.slice(1)));
  $('#waiting').innerHTML = xs.length
    ? xs.map(askCard).join('')
    : '<p class="nothing">Nothing needs you. Tell Opus what you want done next in the box above.</p>';
}

/* ---------- The line ---------- */

function train(t, at = '') {
  const held = t.status === 'needs_input' || t.status === 'failed';
  return `<button type="button" class="train ${held ? 'held' : ''} ${isNew(`train:${t.id}`)}" data-act="open" data-id="${t.id}" data-key="l-${t.id}" data-flip="${t.id}"
    style="--c: var(--s-${t.status})" aria-label="${t.id}, ${esc(t.title)}, ${STATUS_WORDS[t.status]}">
    <span class="dot">${glyph(t.status)}</span><span class="t">${t.id}</span><span class="n">${esc(t.title)}</span>${at ? `<span class="at">${at}</span>` : ''}</button>`;
}

function renderLine() {
  const recent = (t) => t.status !== 'done' || Date.now() - new Date(t.updated || t.created) < 3 * 864e5;
  const live = S.tasks.filter((t) => t.status !== 'dropped' && recent(t));
  const cells = ['<div class="station lane-col">Subscription</div>', ...STATIONS.map(([, l]) => `<div class="station">${l}</div>`)];
  for (const p of S.capacity) {
    const mine = live.filter((t) => t.pool === p.id);
    const left = p.left_pct === null ? 'usage not reported' : `${fmtNum.format(p.left_pct)}% left`;
    cells.push(`<div class="lane-name ${p.burn_down && p.id !== 'human' ? 'burn' : ''}"><b>${esc(laneName(p))}</b><span>${p.id === 'human' ? 'Deep Research, NotebookLM, Veo' : esc(left)}</span></div>`);
    for (const [s] of STATIONS) {
      const here = mine.filter((t) => stationOf(t.status) === s)
        .sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1)));
      const shown = here.slice(0, 3);
      cells.push(`<div class="stop">${shown.map(train).join('')}${here.length > 3 ? `<span class="more">${here.length - 3} more</span>` : ''}</div>`);
    }
  }
  // Phone layout: one block per busy track, idle tracks summarised in a line.
  const busy = S.capacity.filter((p) => live.some((t) => t.pool === p.id));
  const idle = S.capacity.filter((p) => !busy.includes(p) && p.id !== 'human');
  const stationLabel = Object.fromEntries(STATIONS);
  const compact = busy.map((p) => {
    const mine = live.filter((t) => t.pool === p.id)
      .sort((a, b) => STATIONS.findIndex(([s]) => s === stationOf(a.status)) - STATIONS.findIndex(([s]) => s === stationOf(b.status)));
    const left = p.id === 'human' ? '' : (p.left_pct === null ? 'usage not reported' : `${fmtNum.format(p.left_pct)}% left`);
    return `<div class="lane-block"><h3>${esc(laneName(p))}<span>${left}</span></h3><div class="trains">${mine.map((t) => train(t, t.status === 'needs_input' || t.status === 'failed' ? STATUS_WORDS[t.status] : stationLabel[stationOf(t.status)])).join('')}</div></div>`;
  }).join('');
  const idleLine = idle.length ? `<p class="idle-lanes">Idle: ${idle.map((p) => esc(laneName(p))).join(', ')}.</p>` : '';
  $('#line').innerHTML = `<div class="line" role="table" aria-label="Tasks by subscription and stage">${cells.join('')}</div><div class="line-compact">${compact || '<p class="idle-lanes">No live tasks.</p>'}${idleLine}</div>`;
}

/* ---------- Capacity ---------- */

function renderCapacity() {
  $('#capacity').innerHTML = S.capacity.filter((p) => p.id !== 'human').map((p) => {
    const known = p.used_pct !== null;
    const reset = p.next_reset ? `Resets ${fmtReset.format(new Date(p.next_reset))}` : 'No reset window';
    const queue = `${fmtNum.format(p.ready)} ready, ${fmtNum.format(p.proposed)} proposed, ${fmtNum.format(p.running)} running`;
    const expiry = p.days_to_expiry !== null && p.days_to_expiry < 90 ? `. Ends ${fmtDate.format(new Date(p.expires))}` : '';
    const burn = p.burn_down;
    return `<div class="pool ${burn ? 'burn' : ''}">
      <span class="name">${esc(p.label)}</span>
      <span class="right"><button type="button" class="btn small quiet" data-fill="${esc(p.id)}" data-key="fill-${esc(p.id)}">Fill Pool</button></span>
      <div class="gauge ${known ? '' : 'unknown'}" role="img" aria-label="${known ? `${p.used_pct}% used` : 'usage not reported'}"><i style="width:${known ? p.used_pct : 0}%"></i></div>
      <span class="meta">${known ? `${fmtNum.format(p.used_pct)}% used` : `Usage not reported yet. Send “usage ${esc(p.id)} 40”.`} ${burn ? '<strong>Use it before the reset.</strong>' : ''}</span>
      <span class="meta">${reset}. ${queue}${expiry}.</span>
    </div>`;
  }).join('');
}

/* ---------- Activity ---------- */

const EVT = {
  task_proposed: (e) => ['Opus', `proposed ${e.task}: ${e.title}`],
  task_approved: (e) => ['You', `approved ${e.task}`],
  run_started: (e) => [e.worker, `started ${e.task}`],
  run_finished: (e) => [e.task, e.timed_out ? 'ran out of time' : `finished with exit code ${e.exit}`],
  task_review: (e) => [e.task, 'is ready to review'],
  task_needs_input: (e) => [e.task, `needs your answer: ${e.note || ''}`],
  task_failed: (e) => [e.task, `failed: ${e.note || ''}`],
  task_done: (e) => [e.task, 'is done'],
  task_dropped: (e) => [e.task, 'was dropped'],
  task_revised: (e) => ['Opus', `revised ${e.task}${e.was_approved ? '; your approval was cleared' : ''}`],
  inbox_added: (e) => ['You', `asked: ${e.text}`],
  planner_note: (e) => ['Opus', e.text],
  idle_alarm: (e) => [e.label, `has ${e.left} and nothing queued before the reset`],
  nudge_approve: (e) => [e.label, `resets soon with ${e.proposed} task(s) waiting for your go`],
};

function renderActivity() {
  const xs = S.events.filter((e) => EVT[e.type]).slice(0, 14);
  $('#activity').innerHTML = xs.length
    ? xs.map((e) => { const [who, what] = EVT[e.type](e); return `<li><time datetime="${e.ts}">${ago(e.ts)}</time><span><span class="who">${esc(who)}</span> ${esc(what)}</span></li>`; }).join('')
    : '<li><span></span><span class="nothing">Nothing has happened yet.</span></li>';
}

/* ---------- Projects ---------- */

function renderProjects() {
  const rows = S.projects.map((p) => {
    const ts = S.tasks.filter((t) => t.project === p.slug && t.status !== 'dropped');
    const open = ts.filter((t) => t.status !== 'done').length;
    return `<tr><td><span class="pname">${esc(p.name)}</span></td>
      <td><span class="chip ${p.data_class === 'client' ? 'client' : ''}">${p.data_class === 'client' ? 'Client' : p.data_class === 'own' ? 'Yours' : esc(p.data_class)}</span></td>
      <td>${esc(p.works_in || '')}${p.google_account ? `, account ${esc(p.google_account)}` : ''}</td>
      <td class="num">${fmtNum.format(open)}</td>
      <td>${p.repo ? 'Set' : '<span class="muted">Not set yet</span>'}</td></tr>`;
  }).join('');
  $('#projects').innerHTML = `<table><thead><tr><th scope="col">Project</th><th scope="col">Data</th><th scope="col">Works in</th><th scope="col">Open tasks</th><th scope="col">Repo</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/* ---------- Detail sheet (deep-linked as #T12) ---------- */

function openDetail(id) {
  const t = S?.tasks.find((x) => x.id === id);
  const dlg = $('#detail');
  if (!t) { closeDetail(); return; }
  const deps = (t.depends_on || []).map((d) => {
    const x = S.tasks.find((y) => y.id === d);
    return `${d} (${x ? STATUS_WORDS[x.status].toLowerCase() : 'unknown'})`;
  }).join(', ');
  const blocks = S.tasks.filter((x) => (x.depends_on || []).includes(t.id)).map((x) => x.id).join(', ');
  $('#detail-body').innerHTML = `
    <div class="detail-head">
      <div><span class="tid">${t.id}</span> <span class="status-tag" style="--c: var(--s-${t.status})">${STATUS_WORDS[t.status]}</span>
      <h3 id="detail-title">${esc(t.title)}</h3></div>
      <button type="button" class="btn small quiet" data-act="close" aria-label="Close details">Close</button>
    </div>
    <dl class="facts">
      <dt>Project</dt><dd>${esc(projectName(t.project))}</dd>
      <dt>Worker</dt><dd>${esc(t.worker)}, on ${esc(poolLabel(t.pool))}</dd>
      <dt>Budget</dt><dd>${fmtNum.format(t.budget.turns)} turns, ${fmtNum.format(t.budget.minutes)} minutes</dd>
      <dt>Risk</dt><dd>${esc(t.risk)}</dd>
      ${deps ? `<dt>Runs after</dt><dd>${esc(deps)}</dd>` : ''}
      ${blocks ? `<dt>Blocks</dt><dd>${esc(blocks)}</dd>` : ''}
      ${t.run?.branch ? `<dt>Branch</dt><dd translate="no">${esc(t.run.branch)}</dd>` : ''}
      ${t.run?.checks?.length ? `<dt>Checks</dt><dd>${t.run.checks.map((c) => `${esc(c.cmd)}: ${c.ok ? 'passed' : 'failed'}`).join('<br>')}</dd>` : ''}
    </dl>
    ${t.note ? `<p class="note">${esc(t.note)}</p>` : ''}
    <div><h3 style="font-size:1.05rem;margin-bottom:6px">Done when</h3><ul style="margin:0;padding-left:18px">${t.acceptance.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>
    ${t.body ? `<div><h3 style="font-size:1.05rem;margin-bottom:6px">Brief for the worker</h3><p class="body-text">${esc(t.body)}</p></div>` : ''}
    <div class="actions">${actionButtons({ ...t }, 'd').replace(/<button[^>]*data-act="open"[^>]*>Details<\/button>/, '')}${t.run?.log ? `<button type="button" class="btn small quiet" data-act="log" data-id="${t.id}">View Log</button>` : ''}</div>
    <pre class="log" id="log" hidden></pre>`;
  if (!dlg.open) {
    dlg.showModal();
    dlg.style.transform = '';
    // Phone: an edge-attached sheet on the iOS drawer curve. Desktop: a quick, centred fade-scale.
    if (!reduceMotion.matches) {
      if (phone.matches) dlg.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration: 500, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
      else dlg.animate([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    } else {
      dlg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
    }
  }
}

// Exit is faster than entry, and leaves the way it came.
let closing = false;
async function closeDetail(fromY = 0) {
  const dlg = $('#detail');
  if (!dlg.open || closing) return;
  closing = true;
  let anim;
  if (reduceMotion.matches) anim = dlg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' });
  else if (phone.matches) anim = dlg.animate([{ transform: `translateY(${fromY}px)` }, { transform: 'translateY(100%)' }], { duration: 260, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
  else anim = dlg.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.97)' }], { duration: 150, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' });
  await anim.finished.catch(() => {});
  dlg.close();
  anim.cancel();
  dlg.style.transform = '';
  closing = false;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

function syncHash() {
  const id = /^#(T\d+)$/.exec(location.hash)?.[1];
  if (id) openDetail(id);
  else closeDetail();
}

/* ---------- Render with FLIP: trains glide to their new station ---------- */

function render() {
  const before = new Map([...document.querySelectorAll('[data-flip]')].map((el) => [el.dataset.flip, el.getBoundingClientRect()]));
  const focusKey = document.activeElement?.dataset?.key;

  document.body.classList.toggle('paused', S.paused);
  $('#pause').innerHTML = S.paused
    ? '<span class="long">Resume Dispatching</span><span class="short">Resume</span>'
    : '<span class="long">Pause Dispatching</span><span class="short">Pause</span>';
  $('#pause').setAttribute('aria-label', S.paused ? 'Resume dispatching' : 'Pause dispatching');
  const running = S.tasks.filter((t) => t.status === 'running').length;
  const waiting = S.tasks.filter((t) => ['proposed', 'needs_input', 'review', 'failed'].includes(t.status)).length;
  $('#pulse').textContent = S.paused
    ? 'Paused. Running tasks finish, nothing new starts.'
    : `Dispatching. ${fmtNum.format(running)} running, ${fmtNum.format(waiting)} waiting for you${S.inbox ? `, ${fmtNum.format(S.inbox)} hint${S.inbox === 1 ? '' : 's'} with Opus` : ''}.`;
  document.title = waiting ? `(${waiting}) Command Centre` : 'Command Centre';

  renderWaiting(); renderLine(); renderCapacity(); renderActivity(); renderProjects();
  if ($('#detail').open) syncHash();

  if (focusKey) document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });

  firstRender = false;
  if (reduceMotion.matches) return;
  for (const el of document.querySelectorAll('[data-flip]')) {
    const a = before.get(el.dataset.flip);
    if (!a) continue;
    const b = el.getBoundingClientRect();
    const dx = a.left - b.left; const dy = a.top - b.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    // A task moving between stations: on-screen movement, so a strong ease-in-out.
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' });
  }
}

async function refresh() {
  try {
    const next = await api('/api/state');
    const json = JSON.stringify({ ...next, now: 0 });
    if (json === lastJson) return;
    lastJson = json;
    S = next;
    render();
  } catch (e) { say(e.message); }
}

/* ---------- Events ---------- */

const armed = new Map();

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act], [data-fill]');
  if (!el) return;
  if (el.dataset.fill) {
    const r = await api('/api/command', { method: 'POST', body: JSON.stringify({ text: `fill ${el.dataset.fill}` }) });
    say(r.text); lastJson = ''; refresh();
    return;
  }
  const { act, id } = el.dataset;
  if (act === 'open') { location.hash = id; return; }
  if (act === 'close') { closeDetail(); return; }
  if (act === 'log') {
    const r = await api(`/api/tasks/${id}/log`);
    const pre = $('#log'); pre.textContent = r.text; pre.hidden = false;
    return;
  }
  // Destructive: Drop needs a second press within 4 seconds.
  if (act === 'drop' && armed.get(id) !== el) {
    armed.set(id, el);
    el.textContent = 'Confirm Drop'; el.classList.add('armed');
    setTimeout(() => { if (armed.get(id) === el) { armed.delete(id); el.textContent = 'Drop'; el.classList.remove('armed'); } }, 4000);
    return;
  }
  armed.delete(id);
  await runAction(el, id, act);
});

async function runAction(el, id, act) {
  el.disabled = true;
  try {
    const r = await api(`/api/tasks/${id}/${act}`, { method: 'POST' });
    say(r.text);
    // The card answers first: it steps back before the board catches up.
    const card = el.closest('.ask');
    if (card && !/^No task|is \w+, /.test(r.text)) {
      card.classList.add('leaving');
      await new Promise((res) => setTimeout(res, reduceMotion.matches ? 0 : 180));
    }
    if (el.closest('dialog')) closeDetail();
  } catch (e) { say(e.message); el.disabled = false; }
  lastJson = ''; refresh();
}

/* ---------- Hold to run (risky tasks) ---------- */

let hold = null;
function startHold(el) {
  if (hold || el.disabled) return;
  el.classList.add('holding');
  const timer = setTimeout(() => {
    hold = null;
    el.classList.remove('holding');
    runAction(el, el.dataset.id, 'yes');
  }, reduceMotion.matches ? 600 : HOLD_MS);
  hold = { el, timer };
}
function cancelHold() {
  if (!hold) return;
  clearTimeout(hold.timer);
  hold.el.classList.remove('holding');
  hold = null;
}
document.addEventListener('pointerdown', (ev) => {
  const el = ev.target.closest('[data-hold]');
  if (!el || ev.button > 0) return;
  el.setPointerCapture?.(ev.pointerId);
  startHold(el);
});
['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, cancelHold));
document.addEventListener('keydown', (ev) => {
  const el = ev.target.closest?.('[data-hold]');
  if (el && (ev.key === 'Enter' || ev.key === ' ') && !ev.repeat) { ev.preventDefault(); startHold(el); }
});
document.addEventListener('keyup', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') cancelHold(); });
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-hold]');
  if (el && !el.disabled && ev.detail > 0 && !hold) say('This task deploys, pushes or deletes something. Press and hold the button to run it.');
});

/* ---------- Detail sheet: drag down to dismiss (phone) ---------- */

const dlg = $('#detail');
dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); closeDetail(); }); // Escape
dlg.addEventListener('click', (ev) => { if (ev.target === dlg) closeDetail(); }); // backdrop

let drag = null;
dlg.addEventListener('pointerdown', (ev) => {
  if (!phone.matches || drag || ev.target.closest('button, a')) return;
  if (!ev.target.closest('.grabber, .detail-head')) return;
  drag = { id: ev.pointerId, y0: ev.clientY, t0: performance.now(), dy: 0 };
  dlg.setPointerCapture(ev.pointerId);
});
dlg.addEventListener('pointermove', (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  const raw = ev.clientY - drag.y0;
  // 1:1 while the finger is down; resistance past the top.
  drag.dy = raw >= 0 ? raw : raw * 0.2;
  dlg.style.transform = `translateY(${drag.dy}px)`;
});
const endDrag = (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  const { dy, t0 } = drag;
  drag = null;
  const velocity = Math.abs(dy) / Math.max(1, performance.now() - t0);
  if (dy > dlg.offsetHeight * 0.3 || (dy > 10 && velocity > 0.11)) { closeDetail(dy); return; }
  const back = dlg.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 300, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  dlg.style.transform = '';
  back.finished.catch(() => {});
};
dlg.addEventListener('pointerup', endDrag);
dlg.addEventListener('pointercancel', endDrag);

$('#cmd').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const input = $('#cmd-input');
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  const btn = ev.submitter; if (btn) btn.disabled = true;
  try {
    const r = await api('/api/command', { method: 'POST', body: JSON.stringify({ text }) });
    say(r.text); input.value = '';
  } catch (e) { say(e.message); }
  if (btn) btn.disabled = false;
  lastJson = ''; refresh();
});

$('#pause').addEventListener('click', async () => {
  const r = await api('/api/command', { method: 'POST', body: JSON.stringify({ text: S?.paused ? 'resume' : 'pause' }) });
  say(r.text); lastJson = ''; refresh();
});

window.addEventListener('hashchange', syncHash);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
refresh().then(syncHash);
setInterval(refresh, 5000);
