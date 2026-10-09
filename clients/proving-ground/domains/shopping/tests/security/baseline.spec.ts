import { expect, test } from '@framework';

test(
  'shop has no high-risk findings in the ZAP baseline',
  { tag: ['@regression', '@domain:shopping', '@req:SHOP-SEC-1'] },
  async ({ security }) => {
    const alerts = await security.baseline();
    expect(alerts.filter((a) => a.risk === 'high')).toEqual([]);
  },
);
