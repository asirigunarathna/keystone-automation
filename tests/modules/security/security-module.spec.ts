import { expect, test } from '@playwright/test';
import { securityModule, securityOptionsSchema, zapBaseline } from '../../../src/modules/security';

const restore = (key: string, value: string | undefined) =>
  value === undefined ? delete process.env[key] : (process.env[key] = value);

test('security module defaults: pinned ZAP, fail on high, short spider (#45)', () => {
  expect(securityModule).toMatchObject({ name: 'security', status: 'experimental' });
  const o = securityOptionsSchema.parse({});
  expect(o.image).toMatch(/^zaproxy\/zap-stable:\d+\.\d+\.\d+$/);
  expect(o).toMatchObject({ failOn: 'high', spiderMinutes: 1, accepted: [] });
});

test('an accepted risk needs a reason, a reviewer and an expiry', () => {
  const ok = {
    plugin: '10038',
    reason: 'CSP is set by the CDN in front of this environment',
    reviewedBy: 'security lead',
    expires: '2027-01-31',
  };
  expect(securityOptionsSchema.parse({ accepted: [ok] }).accepted).toHaveLength(1);
  expect(() => securityOptionsSchema.parse({ accepted: [{ ...ok, expires: undefined }] })).toThrow();
  expect(() => securityOptionsSchema.parse({ accepted: [{ ...ok, reason: 'fine' }] })).toThrow();
});

test('without a container runtime the baseline fails clearly', async ({}, testInfo) => {
  const previous = process.env.CONTAINER_CLI;
  process.env.CONTAINER_CLI = 'keystone-no-such-runtime';
  try {
    await expect(
      zapBaseline({
        url: 'http://localhost:1',
        outDir: testInfo.outputPath('zap'),
        image: 'zaproxy/zap-stable:2.17.0',
        spiderMinutes: 1,
      }),
    ).rejects.toThrow(/needs a container runtime/);
  } finally {
    restore('CONTAINER_CLI', previous);
  }
});
