// Append-only event log, one JSONL file per month. Everything the dashboard and
// the bot show is derived from these events plus the task files.
import fs from 'node:fs';
import path from 'node:path';
import { P } from './paths.js';

function fileFor(date = new Date()) {
  const ym = date.toISOString().slice(0, 7);
  return path.join(P.events, `${ym}.jsonl`);
}

export function emit(type, data = {}) {
  const ev = { ts: new Date().toISOString(), type, ...data };
  fs.mkdirSync(P.events, { recursive: true });
  fs.appendFileSync(fileFor(), JSON.stringify(ev) + '\n');
  return ev;
}

export function readAll() {
  if (!fs.existsSync(P.events)) return [];
  return fs.readdirSync(P.events)
    .filter((f) => f.endsWith('.jsonl'))
    .sort()
    .flatMap((f) => fs.readFileSync(path.join(P.events, f), 'utf8')
      .split('\n').filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .filter(Boolean));
}

export function recent(n = 50) {
  return readAll().slice(-n);
}

// Cursor-based reading for the notifier: events after position `cursor`.
// The log is append-only, so a position is a stable cursor.
export function after(cursor = 0) {
  const all = readAll();
  return { events: all.slice(cursor), next: all.length };
}
