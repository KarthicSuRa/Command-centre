// Telegram bot: long polling (no public URL needed) + a notifier that turns events
// into messages with buttons. Only your own chat id is ever answered.
import { handle, card, buttonsFor } from './commands.js';
import { readTask } from '../lib/tasks.js';
import { after } from '../lib/events.js';
import { readState, updateState } from '../lib/ledger.js';
import { explain, netReason, explainNet } from './doctor.js';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const OWNER = String(process.env.TELEGRAM_OWNER_ID || '');
const API = `https://api.telegram.org/bot${TOKEN}`;

async function call(method, body) {
  const r = await fetch(`${API}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}

const keyboard = (buttons) => (buttons ? { inline_keyboard: buttons.map((row) => row.map((b) => ({ text: b.text, callback_data: b.data }))) } : undefined);

export async function send(text, buttons) {
  return call('sendMessage', { chat_id: OWNER, text: text.slice(0, 4000), reply_markup: keyboard(buttons) });
}

// Event -> message. Returns null for events you don't need on your phone.
export function render(ev) {
  const t = ev.task ? readTask(ev.task) : null;
  switch (ev.type) {
    case 'task_proposed': return t && t.effective_status === 'proposed' ? { text: `New proposal\n${card(t)}`, buttons: buttonsFor(t) } : null;
    case 'task_review': return t && { text: `Ready for review: ${t.id} ${t.title}\n${t.note || ''}\nBranch ${t.run?.branch || '-'} · log ${t.run?.log || '-'}`, buttons: buttonsFor(t) };
    case 'task_needs_input': return t && { text: `${t.id} needs you: ${t.note}`, buttons: buttonsFor(t) };
    case 'task_failed': return t && { text: `${t.id} failed: ${t.note}`, buttons: buttonsFor(t) };
    case 'planner_note': return { text: `Opus: ${ev.text}` };
    case 'idle_alarm': return { text: `${ev.label} has ${ev.left}, resets in ${Math.round(ev.hours_to_reset)}h and nothing is queued. Reply "fill ${ev.pool}" to have Opus propose work.` };
    case 'nudge_approve': return { text: `${ev.label} resets in ${Math.round(ev.hours_to_reset)}h with ${ev.left}. ${ev.proposed} task(s) for it are waiting for your "go".` };
    default: return null;
  }
}

async function notifier() {
  // First start: don't replay history.
  if (readState().cursor === undefined) updateState((s) => { s.cursor = after(0).next; });
  for (;;) {
    try {
      const { events, next } = after(readState().cursor || 0);
      for (const ev of events) {
        const msg = render(ev);
        if (msg) await send(msg.text, msg.buttons);
      }
      updateState((s) => { s.cursor = next; });
    } catch (e) { console.error('[bot] notify', e.message); }
    await new Promise((r) => setTimeout(r, 4000));
  }
}

async function poller() {
  let offset = 0;
  for (;;) {
    try {
      const updates = await call('getUpdates', { offset, timeout: 50, allowed_updates: ['message', 'callback_query'] });
      for (const u of updates) {
        offset = u.update_id + 1;
        const from = String(u.message?.from?.id || u.callback_query?.from?.id || '');
        if (from !== OWNER) continue; // ignore everyone else, silently
        if (u.message?.text) {
          const r = handle(u.message.text, 'telegram');
          await send(r.text, r.buttons);
        } else if (u.callback_query) {
          const [verb, id] = String(u.callback_query.data).split(':');
          const r = handle(`${verb} ${id}`, 'telegram');
          await call('answerCallbackQuery', { callback_query_id: u.callback_query.id, text: r.text.slice(0, 190) });
          await send(r.text);
        }
      }
    } catch (e) {
      console.error('[bot] poll', e.message, explain(e.message) ? `\n[bot] → ${explain(e.message)}` : '');
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

export async function startBot() {
  if (!TOKEN || !OWNER) {
    console.error('[bot] set TELEGRAM_BOT_TOKEN and TELEGRAM_OWNER_ID (see README)');
    process.exit(1);
  }
  try {
    const me = await call('getMe', {});
    await call('deleteWebhook', {}).catch(() => {});
    await send('Command Centre is online. Send /start for commands.');
    console.log(`[bot] @${me.username} online; sent you a hello`);
  } catch (e) {
    const reason = e.message === 'fetch failed' ? netReason(e) : e.message;
    console.error(`[bot] ${reason}`);
    const fix = explainNet(reason) || explain(e.message);
    console.error(`[bot] → ${fix || 'Run: node src/cli.js doctor'}`);
  }
  await Promise.all([poller(), notifier()]);
}
