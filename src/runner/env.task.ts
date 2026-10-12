import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  environmentDrift,
  listAdapters,
  loadClientEnvironments,
  PROJECT_ROOT,
  resolveSecrets,
  secretKeysFor,
} from '../core';
import '../adapters';

// gh from its fixed install directories, never looked up through PATH.
const GH_DIRS =
  process.platform === 'win32'
    ? ['C:\\Program Files\\GitHub CLI']
    : ['/usr/bin', '/usr/local/bin', '/opt/homebrew/bin'];
function gh(): string {
  const exe = process.platform === 'win32' ? 'gh.exe' : 'gh';
  const found = GH_DIRS.map((dir) => path.join(dir, exe)).find((file) => fs.existsSync(file));
  if (!found) throw new Error(`gh is not installed in ${GH_DIRS.join(', ')}`);
  return found;
}

/**
 * Environment settings (#263), run by `npx keystone env check | sync`: client.config.ts is the one
 * source; this reports drift between its environments and, for sync, copies the secrets an
 * environment maps in its vault adapters into that GitHub environment's secrets. Values pass from
 * the vault to gh on stdin only: never printed, logged or written to disk.
 */
const { client, file, environments } = loadClientEnvironments();
const reports = path.join(PROJECT_ROOT, 'reports');

test('environments resolve without drift', () => {
  const findings = environmentDrift(environments, file.environments as never, (file.defaults ?? {}) as never);
  const lines = [
    `# Environment check — ${client}`,
    '',
    `Environments: ${Object.keys(environments).join(', ')}`,
    '',
    ...(findings.length
      ? findings.map((f) => `- **${f.level}** \`${f.rule}\`: ${f.message}`)
      : ['No drift: every environment resolves, URLs are distinct, no credentials in config.']),
  ];
  fs.mkdirSync(reports, { recursive: true });
  fs.writeFileSync(path.join(reports, 'env-check.md'), `${lines.join('\n')}\n`);
  expect(findings.filter((f) => f.level === 'error').map((f) => f.message)).toEqual([]);
});

test('vault secrets reach the CI environment', async () => {
  test.skip(process.env.KEYSTONE_ENV_TASK !== 'sync', 'sync only');
  const env = process.env.KEYSTONE_SYNC_ENV ?? '';
  const repo = process.env.KEYSTONE_SYNC_REPO ?? '';
  const dryRun = process.env.KEYSTONE_SYNC_DRY_RUN === '1';
  const config = environments[env]?.config;
  expect(config, `environment ${env} resolves`).toBeTruthy();
  const keys = secretKeysFor(
    config!,
    listAdapters()
      .filter((a) => a.kind === 'secrets')
      .map((a) => a.name),
  );
  const secrets = resolveSecrets(config!);
  const lines = [
    `# Secret sync — ${client}/${env} → ${repo || '(no repo)'}${dryRun ? ' (dry run)' : ''}`,
    '',
  ];
  const missing: string[] = [];
  for (const key of keys) {
    const value = await secrets.get(key);
    if (!value) {
      missing.push(key);
      lines.push(`- ${key}: missing in the vault`);
      continue;
    }
    if (!dryRun) {
      const r = spawnSync(gh(), ['secret', 'set', key, '--env', env, '--repo', repo], {
        input: value,
        encoding: 'utf8',
      });
      if (r.status !== 0)
        throw new Error(
          `gh secret set ${key} failed: ${(r.stderr || r.error?.message || '').split('\n')[0]}`,
        );
    }
    lines.push(`- ${key}: ${dryRun ? 'would set' : 'set'}`);
  }
  if (!keys.length) lines.push('No keys mapped by an enabled secrets adapter in this environment.');
  fs.mkdirSync(reports, { recursive: true });
  fs.writeFileSync(path.join(reports, 'env-sync.md'), `${lines.join('\n')}\n`);
  expect(missing).toEqual([]);
});
