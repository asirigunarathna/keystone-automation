import { expect, test } from '@playwright/test';
import { DEFAULT_RUN_POLICY, isMonitorRun } from '../../../src/core';
import { ApiClient } from '../../../src/modules/api';

const restore = (key: string, value: string | undefined) =>
  value === undefined ? delete process.env[key] : (process.env[key] = value);

test('monitor runs select @monitor journeys and refuse writes (#286)', async ({ playwright }) => {
  expect(DEFAULT_RUN_POLICY.monitor).toEqual({ tags: ['@monitor'], target: 'cloud' });
  const previous = process.env.KEYSTONE_MONITOR;
  process.env.KEYSTONE_MONITOR = '1';
  const ctx = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:1/' });
  try {
    expect(isMonitorRun()).toBe(true);
    await expect(new ApiClient(ctx).post('orders', { body: {} })).rejects.toThrow(
      /Monitor runs are read-only: POST orders refused/,
    );
  } finally {
    restore('KEYSTONE_MONITOR', previous);
    await ctx.dispose();
  }
});
