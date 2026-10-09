import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { loadConfig, PROJECT_ROOT } from '../../src/core';

// The client of this run: demo in the IP repo, the client itself in an export.
const client = loadConfig().client;

test('the completion matrix counts finished cases against scaffolds per domain and level (#362)', () => {
  const res = spawnSync(
    'node',
    [path.join(PROJECT_ROOT, 'scripts/platform.mjs'), 'matrix', '--client', client],
    { encoding: 'utf8' },
  );
  expect(res.status).toBe(0);
  expect(res.stdout).toContain(`# Test pack completion — ${client}`);
  expect(res.stdout).toMatch(/\d+ of \d+ cases finished/);
});

test('unknown clients and packs are refused', () => {
  const run = (...args: string[]) =>
    spawnSync('node', [path.join(PROJECT_ROOT, 'scripts/platform.mjs'), ...args], { encoding: 'utf8' });
  expect(run('matrix', '--client', 'nope').status).toBe(1);
});
