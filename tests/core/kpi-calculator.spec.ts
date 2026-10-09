import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const tool = path.join(PROJECT_ROOT, 'scripts/kpis.mjs');
test.skip(!fs.existsSync(tool), 'KPI calculator not present');

type Value = { value: number | string; unit: string; detail: string };
type Calculator = { computeKpis: (input: object) => Record<string, Value> };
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

  test('without data a KPI is absent, never zero', async () => {
    const { computeKpis } = await load();
    expect(computeKpis({ today: '2026-09-09' })).toEqual({});
  });
});
