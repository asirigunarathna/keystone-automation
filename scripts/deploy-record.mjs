/**
 * Deployment events for the DORA keys (#396): the client pipeline records each deployment and each
 * recovery, and npm run kpis computes deployment frequency, lead time, change failure rate, recovery
 * time and rework rate from them. Appends to reports/deployments.jsonl, carried between CI runs like
 * reports/history.jsonl. Deterministic: the commit time comes from git, nothing is estimated.
 *
 *   npm run deploy -- --client <c> --env <env> --status success|failed|restored
 *                     [--commit <sha>] [--kind planned|fix] [--repo <git dir>] [--at <ISO time>]
 *
 * failed: the deployment needed remediation in production; restored: service is back for that commit.
 * kind fix marks an unplanned deployment made to fix a production issue (rework).
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';
import { tool } from './lib/bin.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const client = opt('client');
const env = opt('env');
const status = opt('status');
const kind = opt('kind') ?? 'planned';
if (
  !client ||
  !env ||
  !['success', 'failed', 'restored'].includes(status) ||
  !['planned', 'fix'].includes(kind)
) {
  console.error(
    'Usage: npm run deploy -- --client <c> --env <env> --status success|failed|restored [--commit <sha>] [--kind planned|fix]',
  );
  process.exit(1);
}
const repo = path.resolve(opt('repo') ?? root);
const git = (...args) => spawnSync(tool('git'), ['-C', repo, ...args], { encoding: 'utf8' }).stdout.trim();
const commit =
  opt('commit') ?? process.env.GITHUB_SHA ?? process.env.CI_COMMIT_SHA ?? git('rev-parse', 'HEAD');
const committedAt = git('show', '-s', '--format=%cI', commit) || undefined;
const event = { at: opt('at') ?? new Date().toISOString(), client, env, commit, committedAt, status, kind };
const reports = path.join(root, 'reports');
mkdirSync(reports, { recursive: true });
appendFileSync(path.join(reports, 'deployments.jsonl'), `${JSON.stringify(event)}\n`);
console.log(`deploy: ${status} ${kind} ${commit.slice(0, 8)} to ${client}/${env} recorded`);
