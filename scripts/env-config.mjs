/**
 * Environment settings (#263): client.config.ts is canonical; this checks it and syncs secrets.
 *
 *   npx keystone env check [--client <c>] [--env <any declared env, when there is no dev>]
 *       every environment resolves; no two environments point a URL setting at the same system
 *       when one of them sets it; no credentials written into config (they belong in a vault, #32)
 *   npx keystone env sync --env <env> --repo <owner/name> [--dry-run] [--client <c>]
 *       copies the keys the environment's secrets adapters map from the vault into the GitHub
 *       environment <env> of <repo> (gh CLI, signed in with permission to set secrets);
 *       --dry-run lists the keys and whether the vault has them, never the values
 *
 * Runs inside the test runner so client.config.ts loads exactly as in a test run; exits non-zero on
 * drift or a key missing from the vault.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';
import { nodeBin, packageArgs } from './lib/bin.mjs';

const [command, ...argv] = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
if (!['check', 'sync'].includes(command) || (command === 'sync' && (!opt('env') || !opt('repo')))) {
  console.error(
    'Usage: npx keystone env check [--client <c>] | env sync --env <env> --repo <owner/name> [--dry-run]',
  );
  process.exit(1);
}
const env = { ...process.env, KEYSTONE_ENV_TASK: command };
// The task is not a suite: no run-policy filter may select it away.
delete env.RUN_TRIGGER;
if (opt('client')) env.CLIENT = opt('client');
// The runner loads one environment to start; any declared one will do (dev by default).
if (opt('env')) env.TEST_ENV = opt('env');
if (command === 'sync') {
  env.KEYSTONE_SYNC_ENV = opt('env');
  env.KEYSTONE_SYNC_REPO = opt('repo');
  if (argv.includes('--dry-run')) env.KEYSTONE_SYNC_DRY_RUN = '1';
}
const reports = ['env-check.md', 'env-sync.md'].map((f) => path.join(root, 'reports', f));
for (const f of reports) rmSync(f, { force: true });
const res = spawnSync(
  nodeBin,
  packageArgs('@playwright/test', 'playwright', ['test', '--project=keystone-env', '--reporter=dot']),
  {
    cwd: root,
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  },
);
for (const f of reports) if (existsSync(f)) console.log(readFileSync(f, 'utf8'));
process.exit(res.status ?? 1);
