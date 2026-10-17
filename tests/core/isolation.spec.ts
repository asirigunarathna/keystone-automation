import { expect, test, type Project } from '@playwright/test';
import { isolate, scopeToService } from '../../src/runner/config';

// @isolated cases change state other cases read: they leave the parallel projects and run alone after them (#486).
const projects = [
  { name: 'framework', grep: /.*/ },
  { name: 'web-chromium', testDir: 'clients/acme' },
  { name: 'api', testDir: 'clients/acme' },
  { name: 'keystone-env', testDir: 'src/runner' },
  { name: 'perf', testDir: 'clients/acme', metadata: { module: 'perf' } },
  { name: 'security', testDir: 'clients/acme', metadata: { module: 'security' } },
];

test('every client project leaves @isolated cases to a companion that runs after all of them', () => {
  const out = isolate(projects, undefined, true);
  const by = Object.fromEntries(out.map((p) => [p.name, p]));
  expect(Object.keys(by)).toEqual([
    'keystone-phase',
    'framework',
    'web-chromium',
    'api',
    'keystone-env',
    'perf',
    'security',
    'web-chromium-isolated',
    'api-isolated',
    'security-isolated',
  ]);
  expect(by['framework']).toEqual(projects[0]);
  expect(by['keystone-env']).toEqual(projects[3]);
  expect(by['api']!.grepInvert).toEqual(/@quarantine|@isolated/);
  expect(by['api-isolated']).toMatchObject({
    grep: /@isolated/,
    grepInvert: /@quarantine/,
    fullyParallel: false,
    testDir: 'clients/acme',
  });
  // One isolated project at a time, after every parallel one; all of them in the functional phase.
  expect(by['web-chromium-isolated']!.dependencies).toEqual([
    'web-chromium',
    'api',
    'security',
    'keystone-phase',
  ]);
  expect(by['api-isolated']!.dependencies).toEqual([
    'web-chromium',
    'api',
    'security',
    'web-chromium-isolated',
    'keystone-phase',
  ]);
  // The passive security baseline runs with the functional projects (#585).
  expect(by['security']!.dependencies).toEqual(['keystone-phase']);
  // Load owns the system: the teardown of the functional phase, so it runs last, alone, and even
  // when a functional case failed (a dependency would have been skipped) (#585).
  expect(by['keystone-phase']).toMatchObject({ teardown: 'perf' });
  expect(by['perf']!.dependencies).toBeUndefined();
  expect(by['perf']!.grepInvert).toBeUndefined();
});

test('the run policy still selects among isolated cases, and quarantine can be lifted', () => {
  const iso = isolate(projects, /@smoke|@e2e/, false).find((p) => p.name === 'web-chromium-isolated');
  expect((iso!.grep as RegExp).test('inventory survives @isolated @regression')).toBe(false);
  expect((iso!.grep as RegExp).test('inventory survives @smoke @isolated')).toBe(true);
  expect(iso!.grepInvert).toBeUndefined();
});

test.describe('deployment verifies the deployed service (#261)', () => {
  const portfolio: Project[] = [
    { name: 'web-chromium', metadata: { module: 'web' } },
    { name: 'web-chromium-forge-web', metadata: { module: 'web', system: 'forge-web' } },
    { name: 'api', metadata: { module: 'api' } },
    { name: 'api-forge-api', metadata: { module: 'api', system: 'forge-api' } },
    { name: 'perf', metadata: { module: 'perf' } },
  ];
  const names = (list: Project[]) => list.map((p) => p.name);

  test('a further product keeps only its own projects', () => {
    expect(names(scopeToService(portfolio, 'forge-api', 'api'))).toEqual(['api-forge-api']);
  });

  test('the default system keeps the default projects of its kind', () => {
    expect(names(scopeToService(portfolio, 'forge-shop-web', 'web'))).toEqual(['web-chromium']);
    expect(names(scopeToService(portfolio, 'forge-orders-api', 'api'))).toEqual(['api']);
  });

  test('without a service everything runs; an unknown service is refused', () => {
    expect(scopeToService(portfolio, undefined, undefined)).toHaveLength(5);
    expect(() => scopeToService(portfolio, 'billing', undefined)).toThrow(
      /No projects exercise the deployed service "billing"/,
    );
  });
});

test('the shared isolated phase never waits for a device-bound project (#600)', () => {
  const out = isolate(
    [
      { name: 'mobile-native-android-pixel', testDir: 'clients/acme' },
      { name: 'web-chromium', testDir: 'clients/acme' },
      { name: 'api', testDir: 'clients/acme' },
    ],
    undefined,
    true,
  );
  const by = Object.fromEntries(out.map((p) => [p.name, p]));
  // Selecting the shared CI projects pulls in no native app or device-cloud project.
  expect(by['web-chromium-isolated']!.dependencies).toEqual(['web-chromium', 'api']);
  expect(by['api-isolated']!.dependencies).toEqual(['web-chromium', 'api', 'web-chromium-isolated']);
  // A device project's own isolated cases still run after it, last in the chain.
  expect(by['mobile-native-android-pixel-isolated']!.dependencies).toEqual([
    'web-chromium',
    'api',
    'mobile-native-android-pixel',
    'api-isolated',
  ]);
});
