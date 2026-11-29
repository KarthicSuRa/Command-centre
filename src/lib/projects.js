import fs from 'node:fs';
import path from 'node:path';
import { P, expandHome } from './paths.js';
import { parse } from './fm.js';

export function listProjects() {
  if (!fs.existsSync(P.projects)) return [];
  return fs.readdirSync(P.projects)
    .filter((f) => f.endsWith('.md'))
    .map((f) => getProject(f.replace(/\.md$/, '')))
    .sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9) || a.slug.localeCompare(b.slug));
}

export function getProject(slug) {
  const file = path.join(P.projects, `${slug}.md`);
  if (!/^[a-z0-9-]+$/.test(slug) || !fs.existsSync(file)) return null;
  const { data, body } = parse(fs.readFileSync(file, 'utf8'));
  return {
    slug,
    ...data,
    repo: expandHome(data.repo || ''),
    checks: data.checks || [],
    notes: body.trim(),
  };
}
