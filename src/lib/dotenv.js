// Reads .env forgivingly (Windows Notepad quirks) and reports what it found.
// Never returns or logs secret values: only key names and file problems.
import fs from 'node:fs';
import path from 'node:path';

export function findEnvFile(root) {
  for (const name of ['.env', '.env.txt', 'env', 'env.txt']) {
    const f = path.join(root, name);
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return { file: f, name };
  }
  return null;
}

function decode(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return { text: buf.toString('utf16le').slice(1), enc: 'utf16le' };
  if (buf[0] === 0xfe && buf[1] === 0xff) {
    const sw = Buffer.from(buf); sw.swap16();
    return { text: sw.toString('utf16le').slice(1), enc: 'utf16be' };
  }
  return { text: buf.toString('utf8').replace(/^﻿/, ''), enc: 'utf8' };
}

export function parseEnv(text) {
  const vars = {};
  for (const raw of text.split(/\r?\n|\r/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z0-9_]+)\s*[=:]\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1).trim();
    else v = v.replace(/\s+#.*$/, '').trim();
    vars[m[1].toUpperCase()] = v;
  }
  return vars;
}

// Loads into process.env (existing env wins). Returns a report safe to print.
export function loadEnv(root) {
  const found = findEnvFile(root);
  const report = { file: null, name: null, encoding: null, keys: [], warnings: [] };
  if (!found) return report;
  const { text, enc } = decode(fs.readFileSync(found.file));
  Object.assign(report, { file: found.file, name: found.name, encoding: enc });
  if (found.name !== '.env') report.warnings.push(`File is named "${found.name}"; rename it to ".env" (Windows may hide ".txt").`);
  if (enc !== 'utf8') report.warnings.push(`File is saved as ${enc}; it was read anyway, but UTF-8 is safer.`);
  const vars = parseEnv(text);
  report.keys = Object.keys(vars);
  for (const [k, v] of Object.entries(vars)) if (!(k in process.env)) process.env[k] = v;
  return report;
}
