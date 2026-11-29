#!/usr/bin/env node
// Official Claude usage feed. Claude Code runs this as its status-line command and pipes session
// JSON to stdin; for Pro/Max that JSON includes rate_limits.five_hour / seven_day (used_percentage,
// resets_at in Unix seconds). We record them in the Command Centre ledger and print a short status
// line. Nothing here reads credentials or calls Anthropic: Claude Code hands us the numbers.
// Docs: https://code.claude.com/docs/en/statusline
import { reportUsage } from '../lib/ledger.js';

const iso = (sec) => (sec ? new Date(Number(sec) * 1000).toISOString() : undefined);

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { raw += d; });
process.stdin.on('end', () => {
  let j = {};
  try { j = JSON.parse(raw || '{}'); } catch { /* print something anyway */ }
  const rl = j.rate_limits || {};
  const week = rl.seven_day?.used_percentage;
  const five = rl.five_hour?.used_percentage;
  if (typeof week === 'number') {
    try {
      reportUsage(process.env.CC_CLAUDE_POOL || 'claude', week, {
        source: 'claude-code',
        resets_at: iso(rl.seven_day.resets_at),
        five_hour_pct: typeof five === 'number' ? five : undefined,
        five_hour_resets_at: iso(rl.five_hour?.resets_at),
      });
    } catch { /* never break the status line */ }
  }
  const parts = [j.model?.display_name || 'Claude'];
  if (typeof five === 'number') parts.push(`5h ${Math.round(five)}%`);
  if (typeof week === 'number') parts.push(`week ${Math.round(week)}%`);
  if (typeof j.context_window?.used_percentage === 'number') parts.push(`ctx ${Math.round(j.context_window.used_percentage)}%`);
  process.stdout.write(parts.join(' · '));
});
