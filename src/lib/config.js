import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { P } from './paths.js';

function load(name) {
  return YAML.parse(fs.readFileSync(path.join(P.config, name), 'utf8')) || {};
}

// Re-read on every call: config edits take effect without restarts.
export function config() {
  const pools = load('pools.yaml');
  const workers = load('workers.yaml');
  const settings = load('settings.yaml');
  return {
    timezone: pools.timezone || 'UTC',
    pools: pools.pools || {},
    workers: workers.workers || {},
    ...settings,
  };
}
