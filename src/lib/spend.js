// Keep part of your Claude Pro limits for yourself.
// Headless claude -p runs signed in with Pro use the same 5-hour and weekly limits as your own
// Claude Code use (support.claude.com/en/articles/15036540). This pauses background Claude runs
// before they eat into the share you keep, using the numbers Claude Code's status line reports.
import { config } from './config.js';
import { capacity } from './ledger.js';

export function claudeGuard() {
  const cfg = config();
  const reserve = Number(cfg.claude_reserve_pct ?? 30);
  const fiveMax = Number(cfg.claude_five_hour_max_pct ?? 80);
  const c = capacity().find((p) => p.id === 'claude') || {};
  const fed = c.source === 'claude-code';
  let reason = null;
  if (fed && typeof c.used_pct === 'number' && c.used_pct >= 100 - reserve) reason = `weekly Claude use is ${Math.round(c.used_pct)}%; keeping the last ${reserve}% for you`;
  else if (fed && typeof c.five_hour_pct === 'number' && c.five_hour_pct >= fiveMax) reason = `5-hour Claude window is ${Math.round(c.five_hour_pct)}% used; waiting for it to reset`;
  return { reserve_pct: reserve, five_hour_max_pct: fiveMax, live: fed, weekly_pct: c.used_pct ?? null, five_hour_pct: c.five_hour_pct ?? null, paused: !!reason, reason };
}

export const claudePaused = () => claudeGuard().paused;
