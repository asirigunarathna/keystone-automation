import { expect, test } from '@framework';

test(
  'the shop home page keeps good Core Web Vitals while the API is under load',
  { tag: ['@regression', '@domain:shopping', '@req:SHOP-PERF-1', '@technique:operational-profile'] },
  async ({ perf }) => {
    const result = await perf.run('shop-vitals', { budgets: { lcp: 2500, inp: 200, cls: 0.1 } });
    // Vitals were measured, not skipped: a browser run always reports LCP.
    expect(result.webVitals?.lcp).toBeGreaterThan(0);
  },
);
