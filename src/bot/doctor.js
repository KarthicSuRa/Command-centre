// `cc doctor`: checks the Telegram setup step by step and says what to fix.
// Prints key names and the bot's public username only, never the token.

export const TOKEN_RE = /^\d{6,12}:[A-Za-z0-9_-]{30,}$/;

export function explain(description = '') {
  const d = description.toLowerCase();
  if (d.includes('unauthorized') || d.includes('not found') && !d.includes('chat')) return 'Telegram rejected the token. Copy it again from @BotFather (/mybots → your bot → API Token); if you used /revoke, the old one no longer works.';
  if (d.includes('chat not found')) return 'Telegram does not know this chat. Open your bot in Telegram and press Start, and check TELEGRAM_OWNER_ID is your own numeric ID (ask @userinfobot).';
  if (d.includes('blocked by the user')) return 'You blocked the bot. Open it in Telegram and press Restart.';
  if (d.includes('conflict') && d.includes('webhook')) return 'This bot has a webhook set elsewhere. It is removed automatically on start; run again.';
  if (d.includes('conflict')) return 'Another copy of the bot is running (a second "cc up" window, or another PC with the same token). Close the other one.';
  if (d.includes('fetch failed') || d.includes('enotfound') || d.includes('etimedout') || d.includes('econn')) return 'This PC cannot reach api.telegram.org. Check the internet connection, VPN or firewall.';
  return '';
}

// "fetch failed" hides the real reason; dig it out of e.cause.
export function netReason(e) {
  const c = e?.cause || {};
  return [c.code, c.message].filter(Boolean).join(': ') || e?.message || 'unknown';
}

export function explainNet(reason) {
  const r = reason.toUpperCase();
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|UNABLE_TO_GET_ISSUER/.test(r)) return 'Your network inspects secure traffic with its own certificate (common on company laptops). Run once more with: node --use-system-ca src\\cli.js doctor   (Node 22.15+). If that works, use --use-system-ca for "up" too.';
  if (/ENOTFOUND|EAI_AGAIN/.test(r)) return 'This PC cannot look up api.telegram.org. Either there is no internet, or you must go through a company proxy (see below).';
  if (/ETIMEDOUT|ECONNREFUSED|ECONNRESET|UND_ERR_CONNECT_TIMEOUT|ENETUNREACH/.test(r)) return 'The connection to api.telegram.org was blocked or timed out. On a company network this usually means a proxy is required, or Telegram is blocked by IT policy.';
  return '';
}

async function tg(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}),
  });
  const j = await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
  if (!j.ok) { const e = new Error(j.description || 'error'); e.tg = true; throw e; }
  return j.result;
}

export async function doctor(env, root, out) {
  const ok = (s) => out(`  ✓ ${s}`);
  const bad = (s, fix) => { out(`  ✗ ${s}`); if (fix) out(`    → ${fix}`); return false; };
  out('Telegram check');

  if (!env.file) return bad(`No .env file in ${root}`, 'Create a file named exactly ".env" in that folder (the one with package.json).');
  ok(`Read ${env.file}${env.encoding !== 'utf8' ? ` (${env.encoding})` : ''}`);
  for (const w of env.warnings) out(`  ! ${w}`);

  const token = process.env.TELEGRAM_BOT_TOKEN || '';
  const owner = process.env.TELEGRAM_OWNER_ID || '';
  if (!token) return bad('TELEGRAM_BOT_TOKEN is missing', `Found keys: ${env.keys.join(', ') || 'none'}. Add a line: TELEGRAM_BOT_TOKEN=<token from BotFather>`);
  if (!TOKEN_RE.test(token)) return bad('TELEGRAM_BOT_TOKEN does not look like a bot token', 'It should look like 123456789:AA… with nothing else on the line.');
  ok('Token is set and looks valid');
  if (!owner) return bad('TELEGRAM_OWNER_ID is missing', 'Add a line: TELEGRAM_OWNER_ID=<your numeric ID from @userinfobot>');
  if (!/^\d{5,15}$/.test(owner)) return bad(`TELEGRAM_OWNER_ID "${owner}" is not a number`, 'Use the numeric ID from @userinfobot, not your @username.');
  ok(`Owner ID ${owner}`);

  let me;
  try { me = await tg(token, 'getMe'); } catch (e) {
    if (e.tg) return bad(`Telegram: ${e.message}`, explain(e.message));
    const reason = netReason(e);
    bad(`Cannot reach api.telegram.org (${reason})`, explainNet(reason) || explain(e.message));
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
    out(`    Node ${process.version}; HTTPS_PROXY ${proxy ? 'is set' : 'is not set'}${proxy && !process.env.NODE_USE_ENV_PROXY ? ', but NODE_USE_ENV_PROXY=1 is not (Node only uses the proxy with it, Node 24+)' : ''}.`);
    out('    Test in a browser on this PC: https://api.telegram.org — a page saying 404 means Telegram is reachable from the browser.');
    return false;
  }
  ok(`Token works: bot is @${me.username}`);

  try {
    const wh = await tg(token, 'getWebhookInfo');
    if (wh.url) { await tg(token, 'deleteWebhook'); ok('Removed an old webhook that blocked polling'); }
  } catch { /* not fatal */ }

  try {
    await tg(token, 'sendMessage', { chat_id: owner, text: 'Command Centre check: this bot can reach you. Send /start for commands.' });
  } catch (e) { return bad(`Sending to you failed: ${e.message}`, explain(e.message)); }
  ok(`Sent a test message to you. Open @${me.username} in Telegram.`);
  out('All good. Start it with: node src/cli.js up');
  return true;
}
