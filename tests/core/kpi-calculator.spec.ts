import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const tool = path.join(PROJECT_ROOT, 'scripts/kpis.mjs');
test.skip(!fs.existsSync(tool), 'KPI calculator not present');

type Value = { value: number | string; unit: string; detail: string };
type Calculator = {
  computeKpis: (input: object) => Record<string, Value>;
  changedBranchCoverage: (lcov: string, diff: string) => { taken: number; total: number };
  mutationScore: (report: object) => { detected: number; valid: number };
  testFilesSpec: (clientRel: string) => string;
};
const load = async () => (await import(pathToFileURL(tool).href)) as Calculator;

const d = (id: string, fields: object) => ({
  id,
  title: `defect ${id}`,
  opened: '2026-08-10',
  reopened: 0,
  ...fields,
});

test.describe('KPI calculator (#391)', () => {
  test('defect KPIs follow the catalogue formulas', async () => {
    const { computeKpis } = await load();
    const k = computeKpis({
      today: '2026-09-09',
      defects: [
        d('1', {
          state: 'closed',
          severity: 'high',
          foundIn: 'system-test',
          introducedIn: 'code',
          closed: '2026-08-20',
        }),
        d('2', {
          state: 'closed',
          severity: 'medium',
          foundIn: 'design',
          introducedIn: 'design',
          closed: '2026-09-01',
          reopened: 1,
        }),
        d('3', { state: 'open', severity: 'critical', foundIn: 'production', introducedIn: 'code' }),
        d('4', { state: 'rejected', severity: 'low', foundIn: 'system-test' }),
      ],
    });
    expect(k['defect-detection-percentage']?.value).toBe(66.7); // 2 before release, 1 after
    expect(k['escaped-defects']?.value).toBe(1);
    expect(k['open-defects-by-severity']?.detail).toBe('critical 1, high 0, medium 0, low 0');
    expect(k['phase-containment']?.value).toBe(33.3); // only the design defect was found where introduced
    expect(k['review-effectiveness']?.value).toBe(50);
    expect(k['defect-rejection-rate']?.value).toBe(25);
    expect(k['defect-reopen-rate']?.value).toBe(50);
    expect(k['defect-age']?.value).toBe(30);
    expect(k['defect-find-fix-trend']?.value).toBe('2026-08 +4/-1 2026-09 +0/-1');
  });

  test('automation, coverage and risk KPIs come from runs and the plan', async () => {
    const { computeKpis } = await load();
    const k = computeKpis({
      today: '2026-09-09',
      history: [
        { counts: { passed: 18, failed: 1, flaky: 1 }, durationMs: 240_000 },
        { counts: { passed: 20, failed: 0, flaky: 0 }, durationMs: 300_000 },
        { counts: { passed: 19, failed: 0, flaky: 1 }, durationMs: 360_000 },
      ],
      summary: {
        requirements: [
          { status: 'passed' },
          { status: 'passed' },
          { status: 'failed' },
          { status: 'passed' },
        ],
      },
      results: {
        suites: [
          {
            cases: [
              { status: 'passed', tags: ['@domain:checkout'] },
              { status: 'failed', tags: ['@domain:accounts'] },
              // A risk-tagged case decides its risk on its own: login passes despite the failing domain case.
              { status: 'passed', tags: ['@domain:accounts', '@risk:login'] },
            ],
          },
        ],
      },
      plan: {
        risks: [
          { id: 'pay', domain: 'checkout', likelihood: 3, impact: 5 },
          { id: 'login', domain: 'accounts', likelihood: 2, impact: 5 },
          { id: 'search', domain: 'catalogue', likelihood: 1, impact: 5 },
        ],
      },
    });
    expect(k['pass-rate']?.value).toBe(98.3);
    expect(k['flaky-rate']?.value).toBe(3.3);
    expect(k['feedback-time']?.value).toBe(5);
    expect(k['requirement-coverage']?.value).toBe(75);
    expect(k['risk-coverage']).toEqual({ value: 83.3, unit: '%', detail: 'open: search' }); // (15 + 10) / 30
  });

  test('DORA keys come from recorded deployments (#396)', async () => {
    const { computeKpis } = await load();
    const dep = (at: string, committedAt: string, status: string, kind: string, commit: string) => ({
      at,
      committedAt,
      status,
      kind,
      commit,
    });
    const k = computeKpis({
      today: '2026-09-10',
      days: 28,
      deployments: [
        dep('2026-09-01T12:00:00Z', '2026-09-01T10:00:00Z', 'success', 'planned', 'a'),
        dep('2026-09-08T12:00:00Z', '2026-09-07T12:00:00Z', 'failed', 'planned', 'b'),
        { at: '2026-09-08T15:00:00Z', status: 'restored', commit: 'b' },
        dep('2026-09-09T12:00:00Z', '2026-09-09T08:00:00Z', 'success', 'fix', 'c'),
      ],
    });
    expect(k['deployment-frequency']?.value).toBe(0.8); // 3 deployments in 4 weeks
    expect(k['lead-time-for-changes']?.value).toBe(4); // median of 2 h, 24 h, 4 h
    expect(k['change-failure-rate']?.value).toBe(33.3);
    expect(k['deployment-rework-rate']?.value).toBe(33.3);
    expect(k['failed-deployment-recovery-time']?.value).toBe(3);
  });

  test('SLO attainment and detection time come from monitor runs (#396)', async () => {
    const { computeKpis } = await load();
    const run = (hour: number, status: string) => ({ at: `2026-09-01T${hour}:00:00Z`, status });
    const k = computeKpis({
      today: '2026-09-02',
      monitors: [
        run(10, 'passed'),
        run(11, 'passed'),
        run(12, 'failed'),
        run(13, 'failed'),
        run(14, 'passed'),
      ],
    });
    expect(k['slo-attainment']?.value).toBe(60);
    expect(k['mean-time-to-detect']?.value).toBe(60); // failure seen one monitor interval after the last pass
  });

  test('changed-code coverage joins lcov branches with the diff (#396)', async () => {
    const { changedBranchCoverage } = await load();
    const lcov = [
      'SF:/repo/src/a.ts',
      'BRDA:10,0,0,1',
      'BRDA:10,0,1,0',
      'BRDA:20,0,0,-',
      'BRDA:30,0,0,5',
      'end_of_record',
    ];
    const diff = ['+++ b/src/a.ts', '@@ -9,0 +10,11 @@'];
    // Lines 10–20 changed: three branches there, one taken; line 30 is unchanged and ignored.
    expect(changedBranchCoverage(lcov.join('\n'), diff.join('\n'))).toEqual({ taken: 1, total: 3 });
  });

  test('mutation score counts detected over valid mutants (#396)', async () => {
    const { mutationScore } = await load();
    const mutants = ['Killed', 'Timeout', 'Survived', 'NoCoverage', 'CompileError', 'Ignored'].map(
      (status) => ({
        status,
      }),
    );
    expect(mutationScore({ files: { 'a.ts': { mutants } } })).toEqual({ detected: 2, valid: 4 });
  });

  test('a platform counts as tested when a passing project runs its engine or device (#559)', async () => {
    const { computeKpis } = await load();
    const passing = (project: string) => ({
      id: `${project}:a.spec.ts`,
      cases: [{ status: 'passed', tags: [] }],
    });
    const k = computeKpis({
      today: '2026-10-12',
      plan: {
        platforms: [{ name: 'Chrome' }, { name: 'Safari iOS' }, { name: 'Edge' }, { name: 'Android' }],
      },
      results: { suites: ['web-chromium', 'mobile-iphone-15', 'mobile-pixel-7'].map(passing) },
    });
    expect(k['platform-coverage']).toEqual({ value: 75, unit: '%', detail: 'untested: Edge' });
  });

  test('platform, progress, security, quarantine, maintenance, reporters and effort (#396)', async () => {
    const { computeKpis } = await load();
    const k = computeKpis({
      today: '2026-10-10',
      plan: {
        platforms: [{ name: 'Chromium' }, { name: 'iPhone 15 viewport' }, { name: 'Safari iOS' }],
        estimation: { methods: ['a', 'b'], assumptions: 'x', estimateDays: 20, actualDays: 23 },
      },
      results: {
        suites: [
          { id: 'web-chromium:a.spec.ts', cases: [{ status: 'passed', tags: [] }] },
          { id: 'mobile-iphone-15:a.spec.ts', cases: [{ status: 'failed', tags: [] }] },
        ],
      },
      summary: {
        counts: { passed: 8, failed: 1, flaky: 1, skipped: 10 },
        perf: ['security: http://shop — 2 high, 3 medium, 0 low (fails on high; 0 accepted)', 'p95 1200 ms'],
      },
      quarantined: [
        { file: 'a.spec.ts', since: '2026-09-01' },
        { file: 'b.spec.ts', since: '2026-09-30' },
      ],
      testCommits: [
        { subject: 'fix: x' },
        { subject: 'test: y' },
        { subject: 'feat: z' },
        { subject: 'fix(api): w' },
      ],
      defects: [
        {
          id: '1',
          state: 'open',
          severity: 'high',
          foundIn: 'production',
          opened: '2026-10-01',
          reportedBy: 'customer',
        },
        {
          id: '2',
          state: 'open',
          severity: 'low',
          foundIn: 'production',
          opened: '2026-10-01',
          reportedBy: 'monitoring',
        },
      ],
    });
    expect(k['platform-coverage']).toEqual({
      value: 33.3,
      unit: '%',
      detail: 'untested: iPhone 15 viewport, Safari iOS',
    });
    expect(k['test-execution-progress']?.value).toBe(50);
    expect(k['security-findings']).toEqual({ value: 2, unit: 'high', detail: 'high 2, medium 3, low 0' });
    expect(k['quarantine-age']?.value).toBe(39);
    expect(k['test-maintenance-ratio']?.value).toBe(50);
    expect(k['customer-reported-defects']?.value).toBe(50);
    expect(k['test-effort-variance']?.value).toBe(15);
  });

  test('without data a KPI is absent, never zero', async () => {
    const { computeKpis } = await load();
    expect(computeKpis({ today: '2026-09-09' })).toEqual({});
  });

  test('quarantine is looked for in test files only (#439)', async () => {
    const { testFilesSpec } = await load();
    expect(testFilesSpec('.')).toBe(':(glob)**/*.spec.ts');
    expect(testFilesSpec('clients/acme')).toBe(':(glob)clients/acme/**/*.spec.ts');
  });
});
