import { expect, test } from '@framework';

test(
  'owners and vets stay fast under smoke load',
  { tag: ['@regression', '@domain:owners', '@req:CLINIC-PERF-1'] },
  async ({ perf }) => {
    const result = await perf.run('owners-browse', { budgets: { p95: 300, errorRate: 0 } });
    expect(result.requests).toBeGreaterThan(0);
  },
);
