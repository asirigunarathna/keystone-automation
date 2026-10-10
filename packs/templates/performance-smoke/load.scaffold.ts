// Scaffold (not run): rename to {{domain}}-load.spec.ts once perf/{{domain}}-browse.js calls a real path.
import { expect, test } from '@framework';

test(
  '{{domain}} stays fast under smoke load',
  { tag: ['@regression', '@domain:{{domain}}'] },
  async ({ perf }) => {
    const result = await perf.run('{{domain}}-browse', { budgets: { p95: 800, errorRate: 0.01 } });
    expect(result.requests).toBeGreaterThan(0);
  },
);
