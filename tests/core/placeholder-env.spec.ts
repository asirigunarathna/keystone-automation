import { expect, test } from '@playwright/test';
import { environmentNotConfigured, isPlaceholderHost, projectTargets } from '../../src/core';

// Placeholder environments (#638): a reserved example address is never tested against; its tests are
// reported not run with the reason instead of failing as unreachable.
const config = {
  env: 'dev',
  web: { baseUrl: 'https://dev.shop.example.com/' },
  api: { baseUrl: 'https://api.acme.io/' },
} as Parameters<typeof environmentNotConfigured>[1];

test('reserved example hosts are placeholders; real and local hosts are not', () => {
  const urls = [
    'https://dev.shop.example.com/',
    'https://example.org',
    'http://shop.test:8080',
    'https://checkout.invalid/',
    'https://api.acme.io/',
    'http://localhost:8080',
    'https://example.community/',
    'not a url',
  ];
  expect(urls.map(isPlaceholderHost)).toEqual([true, true, true, true, false, false, false, false]);
});

test("a project's targets are its own base URLs, else the environment's web or API address", () => {
  expect(projectTargets({ name: 'web-chromium', use: { baseURL: 'https://shop.acme.io/' } }, config)).toEqual(
    ['https://shop.acme.io/'],
  );
  expect(projectTargets({ name: 'api', use: {} }, config)).toEqual(['https://api.acme.io/']);
  expect(projectTargets({ name: 'mobile-pixel-7', use: {} }, config)).toEqual([
    'https://dev.shop.example.com/',
  ]);
  expect(projectTargets({ name: 'framework', use: {} }, config)).toEqual([]);
});

test('a project aimed at a placeholder is not run, with the environment, the host and the way out', () => {
  expect(environmentNotConfigured({ name: 'web-chromium', use: {} }, config)).toBe(
    'Not run: environment "dev" is not configured — https://dev.shop.example.com/ is a reserved placeholder ' +
      'host (RFC 2606) that can never answer. Set its real address in client.config.ts, or run another ' +
      'environment (e.g. TEST_ENV=local).',
  );
  expect(environmentNotConfigured({ name: 'api', use: {} }, config)).toBeNull();
  expect(environmentNotConfigured({ name: 'framework', use: {} }, config)).toBeNull();
});
