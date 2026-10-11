import { expect, test } from '@playwright/test';
import { isolate } from '../../src/runner/config';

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
    'framework',
    'web-chromium',
    'api',
    'keystone-env',
    'perf',
    'security',
    'web-chromium-isolated',
    'api-isolated',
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
  // One isolated project at a time, after every parallel one.
  expect(by['web-chromium-isolated']!.dependencies).toEqual(['web-chromium', 'api']);
  expect(by['api-isolated']!.dependencies).toEqual(['web-chromium', 'api', 'web-chromium-isolated']);
  // Load and security own the system: after every functional and isolated project, one at a time.
  expect(by['perf']!.dependencies).toEqual(['web-chromium', 'api', 'web-chromium-isolated', 'api-isolated']);
  expect(by['security']!.dependencies).toEqual([
    'web-chromium',
    'api',
    'web-chromium-isolated',
    'api-isolated',
    'perf',
  ]);
  expect(by['perf']!.grepInvert).toBeUndefined();
});

test('the run policy still selects among isolated cases, and quarantine can be lifted', () => {
  const [, , , , , , iso] = isolate(projects, /@smoke|@e2e/, false);
  expect((iso!.grep as RegExp).test('inventory survives @isolated @regression')).toBe(false);
  expect((iso!.grep as RegExp).test('inventory survives @smoke @isolated')).toBe(true);
  expect(iso!.grepInvert).toBeUndefined();
});
