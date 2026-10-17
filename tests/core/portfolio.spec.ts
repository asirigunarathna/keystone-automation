import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  CLIENTS_DIR,
  domainSpecs,
  resetConfigCache,
  systemDomains,
  systemsOf,
  type FrameworkConfig,
} from '../../src/core';
import { defineApiLayers } from '../../src/modules/api-layers';
import { defineKeystoneConfig } from '../../src/runner/config';

/** Product portfolios (#472): one framework, each domain against its own system. */
const restore = (saved: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
};
test('systems are listed by kind, and their domains map to spec files', () => {
  const config = {
    systems: {
      'code-web': { kind: 'web', baseUrl: 'http://code.test/', domains: ['code-accounts'] },
      'code-api': { kind: 'api', baseUrl: 'http://code.test/api/v1/', domains: ['code-repositories'] },
    },
  } as unknown as FrameworkConfig;
  expect(systemsOf(config, 'web')).toEqual([
    { name: 'code-web', kind: 'web', baseUrl: 'http://code.test/', domains: ['code-accounts'] },
  ]);
  expect(systemsOf(config, 'api').map((s) => s.name)).toEqual(['code-api']);
  expect(domainSpecs(['a', 'b'], 'web')).toEqual([
    '**/domains/a/tests/web/**/*.spec.ts',
    '**/domains/b/tests/web/**/*.spec.ts',
  ]);
});

test('a product absent from an environment gets no projects, and its domains still stay off the defaults', () => {
  const config = {
    systems: { 'code-web': { kind: 'web', domains: ['code-accounts'] } },
  } as unknown as FrameworkConfig;
  expect(systemsOf(config, 'web')).toEqual([]);
  expect(systemDomains(config, 'web')).toEqual(['code-accounts']);
});

test('a portfolio client gets a project per further system, and the defaults leave its domains alone', () => {
  const client = `selftest-portfolio-${process.pid}`;
  const dir = path.join(CLIENTS_DIR, client);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'keystone.json'), JSON.stringify({ modules: ['web', 'api', 'mobile'] }));
  fs.writeFileSync(
    path.join(dir, 'client.config.ts'),
    `import { defineClientConfig } from '@framework';
export default defineClientConfig({
  name: '${client}',
  defaults: {
    systems: {
      'code-web': { kind: 'web', domains: ['code-accounts', 'code-repositories'] },
      'code-api': { kind: 'api', domains: ['code-repositories'] },
    },
    modules: { mobile: { devices: ['Pixel 7'] } },
  },
  environments: {
    local: {
      web: { baseUrl: 'http://shop.test/' },
      api: { baseUrl: 'http://orders.test/api/v3/' },
      systems: { 'code-web': { baseUrl: 'http://code.test/' }, 'code-api': { baseUrl: 'http://code.test/api/v1/' } },
    },
  },
});
`,
  );
  const saved = { CLIENT: process.env.CLIENT, TEST_ENV: process.env.TEST_ENV };
  process.env.CLIENT = client;
  process.env.TEST_ENV = 'local';
  resetConfigCache();
  try {
    const projects = defineKeystoneConfig().projects ?? [];
    const byName = Object.fromEntries(projects.map((p) => [p.name, p]));
    expect(byName['web-chromium']).toMatchObject({
      use: { baseURL: 'http://shop.test/' },
      testIgnore: domainSpecs(['code-accounts', 'code-repositories'], 'web'),
    });
    expect(byName['web-chromium-code-web']).toMatchObject({
      testMatch: domainSpecs(['code-accounts', 'code-repositories'], 'web'),
      metadata: { module: 'web', system: 'code-web' },
      use: { baseURL: 'http://code.test/' },
    });
    expect(byName.api).toMatchObject({ testIgnore: domainSpecs(['code-repositories'], 'api') });
    // Phone emulation runs the shop's web specs only: Forge's domains stay with their system.
    expect(byName['mobile-pixel-7']).toMatchObject({
      use: { baseURL: 'http://shop.test/' },
      testIgnore: domainSpecs(['code-accounts', 'code-repositories'], 'web'),
    });
    expect(byName['api-code-api']).toMatchObject({
      testMatch: domainSpecs(['code-repositories'], 'api'),
      use: { apiBaseUrl: 'http://code.test/api/v1/' },
    });
  } finally {
    restore(saved);
    resetConfigCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a single-product client is unchanged: no system projects, no ignores', () => {
  const projects = defineKeystoneConfig().projects ?? [];
  expect(projects.filter((p) => p.metadata?.system)).toEqual([]);
  expect(projects.find((p) => p.name === 'web-chromium')?.testIgnore).toBeUndefined();
});

test('API layers configured only in another environment declare one skipped case here, not a failure', () => {
  const client = `selftest-layers-${process.pid}`;
  const dir = path.join(CLIENTS_DIR, client);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'client.config.ts'),
    `import { defineClientConfig } from '@framework';
export default defineClientConfig({
  name: '${client}',
  defaults: { api: { baseUrl: 'http://orders.test/' } },
  environments: {
    local: { modules: { 'api-layers': { specs: { orders: { url: 'http://orders.test/openapi.json' } } } } },
    dev: {},
  },
});
`,
  );
  const saved = { CLIENT: process.env.CLIENT, TEST_ENV: process.env.TEST_ENV };
  process.env.CLIENT = client;
  process.env.TEST_ENV = 'dev';
  resetConfigCache();
  const declared: string[] = [];
  const fake = Object.assign((title: string) => void declared.push(title), {
    skip: () => undefined,
    describe: () => undefined,
  });
  try {
    defineApiLayers(fake as never, { name: 'orders', domain: 'checkout' });
    expect(declared).toEqual(['orders API layers']);
    expect(() => defineApiLayers(fake as never, { name: 'ordres' })).toThrow(
      expect.objectContaining({ code: 'API_LAYERS_UNKNOWN_SPEC' }),
    );
  } finally {
    restore(saved);
    resetConfigCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a product keeps its own test-id attribute in its projects (#608)', () => {
  const config = {
    systems: {
      'astronomy-web': {
        kind: 'web',
        baseUrl: 'http://astro.test/',
        domains: ['astro-checkout'],
        testIdAttribute: 'data-cy',
      },
      'code-web': { kind: 'web', baseUrl: 'http://code.test/', domains: ['code-accounts'] },
    },
  } as unknown as FrameworkConfig;
  const [astro, code] = systemsOf(config, 'web');
  expect(astro).toMatchObject({ name: 'astronomy-web', testIdAttribute: 'data-cy' });
  expect(code).not.toHaveProperty('testIdAttribute');
});
