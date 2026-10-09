// Scaffold (not run): rename to baseline.spec.ts; agree failOn and any accepted risks (with expiry) first.
import { expect, test } from '@framework';

test(
  '{{domain}} has no high-risk findings in the ZAP baseline',
  { tag: ['@regression', '@domain:{{domain}}'] },
  async ({ security }) => {
    const alerts = await security.baseline();
    expect(alerts.filter((a) => a.risk === 'high')).toEqual([]);
  },
);
