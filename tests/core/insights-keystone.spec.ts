import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Keystone 360 (#551): the product set loads as rows a reader can trust — plain states, no gaps.
type Rows = Record<string, Record<string, unknown>[]>;
const rowsOf = (rows: Rows, table: string) => rows[table] ?? [];
const load = async () => {
  const lib = pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/insights-keystone.mjs')).href;
  const { productSet } = (await import(lib)) as {
    productSet: (root: string, plan: Map<string, { release: string; done: boolean }>) => { rows: Rows };
  };
  return productSet(PROJECT_ROOT, new Map([['#548', { release: '1.0.0', done: false }]])).rows;
};

test('every product-set table has rows, and states are words a reader understands', async () => {
  const rows = await load();
  for (const [table, list] of Object.entries(rows).filter(([t]) => t !== 'keystone.plan_gaps'))
    expect(list.length, table).toBeGreaterThan(0);
  expect(new Set(rowsOf(rows, 'keystone.rules').map((r) => r.checked_by))).toEqual(
    new Set(['Automated check', 'Review or documentation']),
  );
  expect(
    rowsOf(rows, 'keystone.branches').every((b) => ['Yes', 'No'].includes(String(b.free_or_open_source))),
  ).toBe(true);
});

test('a planned standard carries the release of its card', async () => {
  const rows = await load();
  const planned = rowsOf(rows, 'keystone.standards').filter((s) => s.status === 'planned');
  expect(planned.length).toBeGreaterThan(0);
  expect(planned.every((s) => s.card === '#548' && s.release === '1.0.0')).toBe(true);
});

test('the release outlook is repeatable, ordered, and silent without throughput', async () => {
  const lib = pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/insights-keystone.mjs')).href;
  const { releaseOutlook } = (await import(lib)) as {
    releaseOutlook: (input: {
      dailyCompleted: number[];
      releases: { release: string; open: number }[];
      today: string;
    }) => { release: string; p50: string | null; p85: string | null; p95: string | null }[];
  };
  const input = {
    dailyCompleted: [0, 2, 3, 1, 0, 4],
    releases: [
      { release: '0.9.0', open: 10 },
      { release: '0.10.0', open: 10 },
    ],
    today: '2026-10-12',
  };
  const first = releaseOutlook(input);
  expect(releaseOutlook(input)).toEqual(first);
  const [nine, ten] = first;
  expect(nine?.p50 && nine.p85 && nine.p95).toBeTruthy();
  expect(String(nine?.p50) <= String(nine?.p85) && String(nine?.p85) <= String(nine?.p95)).toBe(true);
  expect(String(ten?.p50) > String(nine?.p50)).toBe(true);
  expect(releaseOutlook({ ...input, dailyCompleted: [0, 0, 0] }).every((r) => r.p50 === null)).toBe(true);
});
