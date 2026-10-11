import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { assessConformance, ENGINE_SERVICES, PROJECT_ROOT, type CaseResult } from '../../src/core';

// Tool parity is proven, not claimed (ADR 0019, #495): each bridge runs the same reference
// scenario and its level comes from the results it produces.
const fixtures = path.join(PROJECT_ROOT, 'tests/conformance');
const playwrightCli = path.join(PROJECT_ROOT, 'node_modules/@playwright/test/cli.js');

test('an empty or partial result reaches no level it cannot prove', () => {
  expect(assessConformance([]).level).toBe('P0');
  const onlyStatuses: CaseResult[] = [
    { id: '1', title: 'conformance passes', status: 'passed', durationMs: 1 },
    { id: '2', title: 'conformance fails', status: 'failed', durationMs: 1, error: { message: 'x' } },
    { id: '3', title: 'conformance skips', status: 'skipped', durationMs: 0 },
  ];
  const report = assessConformance(onlyStatuses);
  expect(report.level).toBe('P1');
  expect(report.checks.find((c) => c.id === 'steps.expected-actual')).toMatchObject({
    passed: false,
    reason: 'passing steps carry no expected result',
  });
});

test('the Playwright bridge reaches P3 on the scenario, with engine services listed as unchecked', ({}, t) => {
  const out = t.outputPath('playwright.json');
  const run = spawnSync(
    process.execPath,
    [playwrightCli, 'test', '-c', path.join(fixtures, 'playwright/playwright.config.ts')],
    {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
      env: { ...process.env, CONFORMANCE_OUT: out, CONFORMANCE_OUTPUT_DIR: t.outputPath('results') },
    },
  );
  expect(run.status, run.stderr).toBe(1); // the scenario's failing case fails the run
  const report = assessConformance(JSON.parse(fs.readFileSync(out, 'utf8')) as CaseResult[]);
  expect(report.checks.filter((c) => !c.passed)).toEqual([]);
  expect(report.level).toBe('P3');
  expect(report.unchecked).toEqual(ENGINE_SERVICES);
});

test('a JUnit-reporting tool (Cypress, Selenium, JMeter, pytest) reaches P1 through import', ({}, t) => {
  const reports = t.outputPath('reports');
  const run = spawnSync(
    process.execPath,
    [
      path.join(PROJECT_ROOT, 'scripts/import-results.mjs'),
      'junit',
      path.join(fixtures, 'junit/scenario.junit.xml'),
      '--name',
      'conformance',
      '--reports',
      reports,
    ],
    { cwd: PROJECT_ROOT, encoding: 'utf8' },
  );
  expect(run.status, run.stderr).toBe(0);
  const imported = JSON.parse(fs.readFileSync(path.join(reports, 'imported/conformance.json'), 'utf8')) as {
    suites: { cases: CaseResult[] }[];
  };
  const report = assessConformance(imported.suites.flatMap((s) => s.cases));
  expect(report.level).toBe('P1');
  // What a native bridge adds (#72, #73): steps, tags to requirements, retries.
  expect(report.checks.filter((c) => !c.passed).map((c) => c.id)).toEqual(
    expect.arrayContaining(['steps.expected-actual', 'tags.traceability', 'results.retries']),
  );
});
