import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

test('trends summarise pass rate, flaky rate, duration and unstable cases across runs (#61)', ({}, testInfo) => {
  const reports = testInfo.outputPath('reports');
  fs.mkdirSync(reports, { recursive: true });
  const run = (
    status: string,
    passed: number,
    failed: number,
    flaky: number,
    durationMs: number,
    unstable: string[],
  ) =>
    JSON.stringify({
      at: '2026-10-09T08:00:00.000Z',
      client: 'demo',
      env: 'dev',
      trigger: 'pr',
      status,
      durationMs,
      counts: { passed, failed, flaky, skipped: 0 },
      unstable: unstable.map((key) => ({ key, outcome: 'flaky' })),
    });
  fs.writeFileSync(
    path.join(reports, 'history.jsonl'),
    [
      run('passed', 9, 0, 1, 10_000, ['todo.spec.ts:5 adds items']),
      run('failed', 8, 1, 1, 20_000, ['todo.spec.ts:5 adds items']),
      JSON.stringify({
        at: '2026-10-09T09:00:00.000Z',
        client: 'other',
        env: 'dev',
        status: 'passed',
        counts: { passed: 1, failed: 0, flaky: 0, skipped: 0 },
      }),
    ].join('\n'),
  );
  const res = spawnSync(
    'node',
    [path.join(PROJECT_ROOT, 'scripts/trends.mjs'), '--client', 'demo', '--reports', reports],
    { encoding: 'utf8' },
  );
  expect(res.status).toBe(0);
  const md = fs.readFileSync(path.join(reports, 'trends.md'), 'utf8');
  expect(md).toContain(
    'Last 2 runs: **1/2 green** · case pass rate 85.0% · flaky rate 10.0% · duration 20s (+100.0% vs earlier runs)',
  );
  expect(md).toContain('- 2× todo.spec.ts:5 adds items');
});
