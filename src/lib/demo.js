// Sample tasks so you can see the dashboard working. Marked proposed_by: demo,
// which the dispatcher never runs. `cc demo clear` removes them completely.
import fs from 'node:fs';
import path from 'node:path';
import { P } from './paths.js';
import { listTasks, proposeTask, approveTask, setStatus } from './tasks.js';
import { reportUsage } from './ledger.js';
import { emit } from './events.js';

const ago = (min) => new Date(Date.now() - min * 60000).toISOString();

export function seedDemo() {
  clearDemo();
  const mk = (t) => proposeTask({ body: 'Sample task for the demo. Nothing will run.', proposed_by: 'demo', ...t });
  const design = mk({ project: 'pulse-support-360', title: 'Design the Slack alert for failed SOM orders', type: 'plan', acceptance: ['Message format agreed', 'Example saved to kb/pulse/'] });
  const build = mk({ project: 'pulse-support-360', title: 'Build the Slack alert sender', type: 'implement', depends_on: [design.id], acceptance: ['Failed order posts to #ops within 60 s', 'Unit tests pass'] });
  mk({ project: 'pulse-support-360', title: 'Write tests for the alert formatter', type: 'test', depends_on: [build.id], acceptance: ['Covers 5 failure types'] });
  mk({ project: 'mcm-ecommerce', title: 'Deploy the SOM export retry fix to staging', type: 'implement', acceptance: ['Retries succeed on staging'] });
  const dePath = mk({ project: 'synthetic-monitoring', title: 'Add the checkout golden path for the DE storefront', type: 'implement', acceptance: ['Playwright run green on staging DE'] });
  const research = mk({ project: 'som-ai-assistant', title: 'Research SOM order-routing failure patterns', type: 'research', acceptance: ['Report saved to kb/som/'] });
  const spark = mk({ project: 'command-centre', title: 'Add a 7-day usage chart per subscription', type: 'implement', worker: 'antigravity-b', acceptance: ['One line per pool'] });
  const readme = mk({ project: 'pulse-support-360', title: 'Refresh the README quick start', type: 'boilerplate', acceptance: ['Five clear setup steps'] });
  const topo = mk({ project: 'infra-topology-map', title: 'Map MuleSoft API dependencies from logs', type: 'read', acceptance: ['Graph of 20+ APIs'] });

  approveTask(design.id, 'demo'); setStatus(design.id, 'running', { run: { started: ago(6), worker: design.worker } });
  approveTask(spark.id, 'demo');
  approveTask(topo.id, 'demo'); setStatus(topo.id, 'running', { run: { started: ago(14), worker: topo.worker } });
  approveTask(dePath.id, 'demo'); setStatus(dePath.id, 'review', { note: '3 files changed, 84 lines added. Checks passed.' });
  setStatus(research.id, 'needs_input', { note: 'Your turn: run Deep Research on Google account C, then drop the PDF in inbox/.' });
  approveTask(readme.id, 'demo'); setStatus(readme.id, 'done', { note: 'Accepted' });
  emit('planner_note', { text: 'I split the Slack alerts into design, build and tests. Approve the build when the design is done.' });

  reportUsage('claude', 46);
  reportUsage('antigravity-a', 38);
  reportUsage('antigravity-b', 12);
  reportUsage('opencode-free', 8);
  return listTasks().filter((t) => t.proposed_by === 'demo').length;
}

export function clearDemo() {
  let n = 0;
  for (const t of listTasks().filter((x) => x.proposed_by === 'demo')) {
    fs.rmSync(path.join(P.tasks, `${t.id}.md`), { force: true });
    fs.rmSync(path.join(P.approvals, `${t.id}.json`), { force: true });
    n += 1;
  }
  return n;
}
