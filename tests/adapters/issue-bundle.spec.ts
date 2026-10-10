import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import type { AdapterContext, CaseResult, Reporter, RunResult } from '../../src/core';
import { fingerprint, issueBundleReporter } from '../../src/adapters/reporters/issue-bundle';

const failed: CaseResult = {
  id: 'c1',
  title: 'Checkout › pays with a saved card',
  tags: ['@smoke', '@req:ORD-12', '@tc:TC-310'],
  testCaseId: 'TC-310',
  requirements: ['ORD-12'],
  status: 'failed',
  durationMs: 900,
  retries: 1,
  error: { message: 'Timed out 5000ms waiting for status "Confirmed"\n    at checkout.flow.ts:42' },
  steps: [
    {
      title: 'Then the order is confirmed',
      status: 'failed',
      durationMs: 5,
      expected: 'status Confirmed',
      actual: 'status Pending',
      steps: [],
    },
  ],
  metrics: [],
  artifacts: [],
};
const run = (cases: CaseResult[]): RunResult =>
  ({
    schemaVersion: '1.1.0',
    coreVersion: '1.7.0',
    id: 'run-1',
    client: 'acme',
    env: 'staging',
    status: 'failed',
    startedAt: '2026-10-09T08:00:00.000Z',
    finishedAt: '2026-10-09T08:01:00.000Z',
    durationMs: 60_000,
    modules: [],
    suites: [{ id: 's', name: 'domains/orders/tests/web/checkout.spec.ts', module: 'web', cases }],
    diagnostics: [],
  }) as RunResult;

test('a failed case becomes a ready-to-file bundle with step, reproduce and known-failure entry (#29)', async ({}, testInfo) => {
  const outputDir = testInfo.outputPath('issues');
  const reporter = issueBundleReporter.create({
    options: { outputDir },
  } as unknown as AdapterContext) as Reporter;
  await reporter.onRunEnd(
    run([
      failed,
      { ...failed, id: 'c2', title: 'Checkout › passes', status: 'passed', error: undefined, steps: [] },
    ]),
  );

  const files = fs.readdirSync(outputDir).sort();
  expect(files).toEqual([`${fingerprint(failed)}.md`, 'index.md']);
  const md = fs.readFileSync(`${outputDir}/${fingerprint(failed)}.md`, 'utf8');
  expect(md).toContain('# Checkout › pays with a saved card fails on acme/staging');
  expect(md).toContain('| Requirement | ORD-12 |');
  expect(md).toContain(
    'Step **Then the order is confirmed** — expected: status Confirmed — actual: status Pending',
  );
  expect(md).toContain(
    'CLIENT=acme TEST_ENV=staging npx playwright test -g "Checkout › pays with a saved card"',
  );
  expect(md).toContain('"bug": "<issue link>"');
  // DEF-007: severity suggested from the suite, priority left to triage; DEF-008: phase found.
  expect(md).toContain('| Severity | high (suggested; testing confirms) |');
  expect(md).toContain('| Priority | set by the business in triage (DEF-007) |');
  expect(md).toContain('"foundIn": "system-test"');
});

test('the same defect keeps its fingerprint when only numbers change', () => {
  const again = { ...failed, error: { message: 'Timed out 7000ms waiting for status "Confirmed"' } };
  expect(fingerprint(again)).toBe(fingerprint(failed));
  expect(fingerprint({ ...failed, error: { message: 'Payment declined' } })).not.toBe(fingerprint(failed));
});
