import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

test('the completion matrix counts finished cases against scaffolds per domain and level (#362)', () => {
  const res = spawnSync(
    'node',
    [path.join(PROJECT_ROOT, 'scripts/platform.mjs'), 'matrix', '--client', 'demo'],
    { encoding: 'utf8' },
  );
  expect(res.status).toBe(0);
  expect(res.stdout).toMatch(/# Test pack completion — demo\n\n\d+ of \d+ cases finished/);
  expect(res.stdout).toMatch(/\| todo \| .*\d+ \/ \d+/);
});

test('unknown clients and packs are refused', () => {
  const run = (...args: string[]) =>
    spawnSync('node', [path.join(PROJECT_ROOT, 'scripts/platform.mjs'), ...args], { encoding: 'utf8' });
  expect(run('matrix', '--client', 'nope').status).toBe(1);
});
