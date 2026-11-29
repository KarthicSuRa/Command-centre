// Claude headless spend this month, from the per-run cost each `claude -p` reports.
// Used to stop Claude runs before the monthly Agent SDK credit runs out, so nothing can
// spill into paid usage credits even if you ever switch those on.
import { readAll } from './events.js';
import { config } from './config.js';

export function monthSpend() {
  const month = new Date().toISOString().slice(0, 7);
  return readAll().filter((e) => e.type === 'run_usage' && e.ts.startsWith(month) && typeof e.cost_usd === 'number')
    .reduce((a, e) => a + e.cost_usd, 0);
}

// true when Claude runs should stop for the rest of the month.
export function claudeBudgetReached() {
  const cfg = config();
  if (cfg.budget_guard === false) return false;
  const credit = Number(cfg.monthly_sdk_credit_usd);
  if (!credit) return false;
  return monthSpend() >= credit * (cfg.budget_guard_at ?? 0.95);
}
