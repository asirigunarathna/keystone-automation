import { expect, test } from '@framework';

test(
  'shop has no high-risk findings in the ZAP baseline',
  {
    tag: [
      '@regression',
      '@domain:shopping',
      '@req:SHOP-SEC-1',
      '@technique:attack',
      '@risk:search-injection',
    ],
  },
  async ({ security }) => {
    const alerts = await security.baseline();
    expect(alerts.filter((a) => a.risk === 'high')).toEqual([]);
  },
);
