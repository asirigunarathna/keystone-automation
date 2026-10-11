/**
 * Runs the cases the run policy selects for a trigger (#80; DEFAULT_RUN_POLICY in src/core).
 *
 *   npm run test:trigger -- <trigger> [--container] [<playwright args>]
 *   e.g. npm run test:trigger -- pr        npm run test:trigger -- pre-stage --container
 *
 * pre-push and pr run only the cases affected by the change (--only-changed against origin/dev):
 * that is an economy rule for early triggers, not a selection a client configures.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { nodeBin, packageArgs } from './lib/bin.mjs';

const root = path.resolve(import.meta.dirname, '..');
const [trigger, ...rest] = process.argv.slice(2);
if (!trigger) {
  console.error('Usage: npm run test:trigger -- <trigger> [--container] [<playwright args>]');
  process.exit(1);
}
const container = rest.includes('--container');
const args = rest.filter((a) => a !== '--container');
if (['pre-push', 'pr'].includes(trigger) && !args.some((a) => a.startsWith('--only-changed'))) {
  args.unshift('--only-changed=origin/dev');
}

const env = { ...process.env, RUN_TRIGGER: trigger };
const cmd = container
  ? [nodeBin, [path.join(root, 'scripts/container.mjs'), ...args]]
  : [nodeBin, packageArgs('@playwright/test', 'playwright', ['test', ...args])];
const result = spawnSync(cmd[0], cmd[1], { stdio: 'inherit', cwd: root, env });
process.exit(result.status ?? 1);
