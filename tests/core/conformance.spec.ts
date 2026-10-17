import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  assessConformance,
  ENGINE_SERVICES,
  PROJECT_ROOT,
  type CaseResult,
  type StepResult,
} from '../../src/core';
import { cypressCases, type CypressEvent, type CypressSpecResults } from '../../src/runner/cypress';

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

test('the Cypress bridge reaches P3 on the scenario recorded from a real Cypress run (#72)', () => {
  // Recorded with cypress/included in a container: tests/conformance/cypress/cypress.config.js.
  const { spec, results, events } = JSON.parse(
    fs.readFileSync(path.join(fixtures, 'cypress/recorded.json'), 'utf8'),
  ) as { spec: string; results: CypressSpecResults; events: CypressEvent[] };
  const cases = cypressCases(spec, results, events);
  const report = assessConformance(cases);
  expect(report.checks.filter((c) => !c.passed)).toEqual([]);
  expect(report.level).toBe('P3');
  const fails = cases.find((c) => c.title.includes('conformance fails'))!;
  // Only the final attempt's steps count; the failing step carries expected and actual.
  expect(fails.steps).toEqual([
    expect.objectContaining({ title: 'Check the total', status: 'failed', expected: 'Total 10' }),
  ]);
  expect((fails.steps as StepResult[])[0]?.actual).toContain("expected 'Total 9' to equal 'Total 10'");
  expect((fails.artifacts ?? []).map((a) => a.kind)).toEqual(['screenshot', 'screenshot']);
  expect(cases.find((c) => c.title.includes('conformance retries'))).toMatchObject({
    status: 'passed',
    retries: 1,
  });
});
