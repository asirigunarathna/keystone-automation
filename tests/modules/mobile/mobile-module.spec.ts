import { expect, test } from '@playwright/test';
import type { FrameworkConfig } from '../../../src/core';
import { mobileProjects } from '../../../src/modules/mobile';

const config = (mobile: object) =>
  ({
    client: 'x',
    env: 'dev',
    web: { baseUrl: 'http://keystone.test/', headless: true, defaultTimeoutMs: 5_000 },
    modules: { mobile },
  }) as unknown as FrameworkConfig;

test('one emulation project per device, named so it never reads as real-device coverage (#27)', () => {
  const projects = mobileProjects(config({ devices: ['Pixel 7', 'iPad Mini'] }), { testDir: 'clients/x' });
  expect(projects.map((p) => p.name)).toEqual(['mobile-pixel-7', 'mobile-ipad-mini']);
  expect(projects[0]!.use).toMatchObject({
    isMobile: true,
    hasTouch: true,
    browserName: 'chromium',
    baseURL: 'http://keystone.test/',
  });
  expect(projects[0]!.testMatch).toBe('**/tests/web/**/*.spec.ts');
});

test('tags select whole tags only', () => {
  const [p] = mobileProjects(config({ devices: ['Pixel 7'], tags: ['@smoke'] }), { testDir: 'clients/x' });
  const grep = p!.grep as RegExp;
  expect(grep.test('adds items @smoke @domain:todo')).toBe(true);
  expect(grep.test('adds items @smoke-extended')).toBe(false);
});

test('an unknown device fails fast', () => {
  expect(() => mobileProjects(config({ devices: ['Nokia 3310'] }), { testDir: 'clients/x' })).toThrow(
    /Unknown device/,
  );
});
