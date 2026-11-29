import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';

const root = sandbox();
const C = await import('../src/lib/configedit.js');
const { config } = await import('../src/lib/config.js');
const { getProject } = await import('../src/lib/projects.js');

test('editing a subscription keeps the comments in pools.yaml', () => {
  C.updatePool('antigravity-b', { weekly_reset: { day: 'tue', time: '07:30' }, expires: '2027-06-01', max_parallel: 1, min_gap_seconds: 120 });
  const p = config().pools['antigravity-b'];
  assert.deepEqual(p.weekly_reset, { day: 'tue', time: '07:30' });
  assert.equal(p.min_gap_seconds, 120);
  assert.match(fs.readFileSync(path.join(root, 'config', 'pools.yaml'), 'utf8'), /# Capacity pools/);
});

test('bad values are refused with a plain message', () => {
  assert.throws(() => C.updatePool('antigravity-b', { weekly_reset: { day: 'someday', time: '07:30' } }), /mon to sun/);
  assert.throws(() => C.updatePool('antigravity-b', { max_parallel: 9 }), /1 to 4/);
  assert.throws(() => C.updatePool('nope', {}), /Unknown subscription/);
});

test('projects: edit, guard data class, and add', () => {
  const p = C.updateProject('pulse-support-360', { repo: '/home/k/code/pulse', google_account: 'A', checks: ['npm test', ' '] });
  assert.equal(p.repo, '/home/k/code/pulse');
  assert.deepEqual(p.checks, ['npm test']);
  assert.throws(() => C.updateProject('mcm-ecommerce', { default_worker: 'opencode-free' }), /isn't allowed on client/);
  assert.throws(() => C.updateProject('pulse-support-360', { repo: 'relative/path' }), /full path/);
  const n = C.createProject({ name: 'Swisscom AI assessment', data_class: 'own', default_worker: 'antigravity-c' });
  assert.equal(n.slug, 'swisscom-ai-assessment');
  assert.ok(getProject('swisscom-ai-assessment'));
});

test('automation settings', () => {
  const c = C.updateSettings({ planner_mode: 'interactive', review: false, max_fix_attempts: 2, monthly_sdk_credit_usd: 25, owner: 'Karthic' });
  assert.equal(c.planner.mode, 'interactive');
  assert.equal(c.loop.review, false);
  assert.equal(c.loop.max_fix_attempts, 2);
  assert.equal(c.monthly_sdk_credit_usd, 25);
  assert.throws(() => C.updateSettings({ planner_mode: 'turbo' }), /interactive or headless/);
});
