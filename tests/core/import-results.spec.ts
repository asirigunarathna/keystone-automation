import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { caseResultSchema, PROJECT_ROOT } from '../../src/core';

const script = path.join(PROJECT_ROOT, 'scripts/import-results.mjs');
const fixture = (f: string) => path.join(PROJECT_ROOT, 'tests/core/fixtures/import', f);
const run = (reports: string, ...args: string[]) =>
  spawnSync('node', [script, ...args, '--reports', reports], { encoding: 'utf8' });

test('JUnit and k6 results join the run summary as results-model cases (#199)', ({}, testInfo) => {
  const reports = testInfo.outputPath('reports');
  fs.mkdirSync(reports, { recursive: true });
  fs.writeFileSync(
    path.join(reports, 'summary.json'),
    JSON.stringify({
      status: 'passed',
      counts: { passed: 5, failed: 0, flaky: 0, skipped: 0 },
      failures: [],
    }),
  );
  expect(run(reports, 'junit', fixture('cypress.junit.xml'), '--name', 'cypress').status).toBe(0);
  expect(
    run(reports, 'k6', fixture('k6-summary.json'), '--name', 'checkout-load', '--p95', '800').status,
  ).toBe(0);

  const summary = JSON.parse(fs.readFileSync(path.join(reports, 'summary.json'), 'utf8'));
  expect(summary.counts).toEqual({ passed: 7, failed: 1, flaky: 0, skipped: 1 });
  expect(summary.status).toBe('failed');
  expect(summary.imported.map((i: { name: string }) => i.name)).toEqual(['cypress', 'checkout-load']);
  expect(summary.failures[0]).toMatchObject({
    title: 'applies a voucher & shows the discount',
    error: 'expected "10%" to equal "15%"',
  });

  const imported = JSON.parse(fs.readFileSync(path.join(reports, 'imported/checkout-load.json'), 'utf8'));
  const [load] = imported.suites[0].cases;
  expect(caseResultSchema.parse(load).metrics.map((m: { name: string }) => m.name)).toEqual([
    'perf.checkout-load.p95',
    'perf.checkout-load.error-rate',
    'perf.checkout-load.rps',
  ]);
});

test('unknown formats are refused', ({}, testInfo) => {
  expect(run(testInfo.outputPath('r'), 'allure', fixture('k6-summary.json')).status).toBe(1);
});
