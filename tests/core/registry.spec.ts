import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  CORE_API_VERSION,
  PROJECT_ROOT,
  defineModule,
  FrameworkError,
  listModules,
  useModule,
} from '../../src/core';
import { moduleSettingsSchema } from '../../src/core/config/schema';
import { isValidRange, satisfies } from '../../src/core/lifecycle/semver';

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return e instanceof FrameworkError ? e.code : 'UNEXPECTED';
  }
  return undefined;
};

test.describe('module registry', () => {
  test('registers and resolves a stable module', () => {
    defineModule({ name: 't-stable', version: '1.0.0', status: 'stable', description: 'x' });
    expect(useModule('t-stable').version).toBe('1.0.0');
    expect(listModules().map((m) => m.name)).toContain('t-stable');
  });

  test('rejects invalid descriptors', () => {
    const bad = { description: 'x', status: 'stable' as const };
    expect(codeOf(() => defineModule({ ...bad, name: 'Bad_Name', version: '1.0.0' }))).toBe('MODULE_INVALID');
    expect(codeOf(() => defineModule({ ...bad, name: 't-ver', version: 'v1' }))).toBe('MODULE_INVALID');
    expect(
      codeOf(() => defineModule({ name: 't-dep', version: '1.0.0', status: 'deprecated', description: 'x' })),
    ).toBe('MODULE_INVALID');
  });

  test('rejects conflicting versions of the same module', () => {
    defineModule({ name: 't-dup', version: '1.0.0', status: 'stable', description: 'x' });
    expect(
      codeOf(() => defineModule({ name: 't-dup', version: '2.0.0', status: 'stable', description: 'x' })),
    ).toBe('MODULE_CONFLICT');
  });

  test('blocks retired and disabled modules, allows deprecated', () => {
    defineModule({
      name: 't-old',
      version: '1.0.0',
      status: 'retired',
      description: 'x',
      replacedBy: 't-new',
    });
    defineModule({
      name: 't-dep2',
      version: '1.0.0',
      status: 'deprecated',
      description: 'x',
      replacedBy: 't-new',
    });
    defineModule({ name: 't-off', version: '1.0.0', status: 'stable', description: 'x' });

    expect(codeOf(() => useModule('t-old'))).toBe('MODULE_RETIRED');
    expect(codeOf(() => useModule('t-off', { modules: { 't-off': { enabled: false } } }))).toBe(
      'MODULE_DISABLED',
    );
    expect(codeOf(() => useModule('missing'))).toBe('MODULE_NOT_FOUND');
    expect(useModule('t-dep2').status).toBe('deprecated');
  });

  test('rejects modules built for another core API', () => {
    const major = CORE_API_VERSION.split('.')[0] ?? '';
    expect(
      codeOf(() =>
        defineModule({
          name: 't-future',
          version: '1.0.0',
          status: 'stable',
          description: 'x',
          coreApi: `^${+major + 1}.0.0`,
        }),
      ),
    ).toBe('MODULE_INCOMPATIBLE');
    expect(
      codeOf(() =>
        defineModule({
          name: 't-range',
          version: '1.0.0',
          status: 'stable',
          description: 'x',
          coreApi: 'latest',
        }),
      ),
    ).toBe('MODULE_INVALID');
    defineModule({
      name: 't-compat',
      version: '1.0.0',
      status: 'stable',
      description: 'x',
      coreApi: `^${major}.0.0`,
    });
    expect(useModule('t-compat').coreApi).toBe(`^${major}.0.0`);
  });

  test('keeps retired modules registered across core majors', () => {
    defineModule({
      name: 't-gone',
      version: '1.0.0',
      status: 'retired',
      description: 'x',
      replacedBy: 't-new',
      coreApi: '^0.1.0',
    });
    expect(codeOf(() => useModule('t-gone'))).toBe('MODULE_RETIRED');
  });

  test('enforces the version range a client pins', () => {
    defineModule({ name: 't-upgraded', version: '2.1.0', status: 'stable', description: 'x' });
    expect(
      useModule('t-upgraded', { modules: { 't-upgraded': { enabled: true, version: '^2.0.0' } } }).version,
    ).toBe('2.1.0');
    expect(
      codeOf(() =>
        useModule('t-upgraded', { modules: { 't-upgraded': { enabled: true, version: '^1.0.0' } } }),
      ),
    ).toBe('MODULE_VERSION_MISMATCH');
    expect(moduleSettingsSchema.safeParse({ version: 'one' }).success).toBe(false);
  });

  test('built-in modules declare a compatible core API', () => {
    // Every module present (all of them in the IP, the selected ones in a client export).
    const names = fs.readdirSync(path.join(PROJECT_ROOT, 'src/modules'));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    for (const name of names) require(path.join(PROJECT_ROOT, 'src/modules', name));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      const { coreApi } = listModules().find((m) => m.name === name) ?? {};
      expect(coreApi && satisfies(CORE_API_VERSION, coreApi), name).toBeTruthy();
    }
  });
});

test.describe('semver ranges', () => {
  const cases: [string, string, boolean][] = [
    ['1.2.3', '1.2.3', true],
    ['1.2.4', '1.2.3', false],
    ['1.9.0', '^1.2.0', true],
    ['2.0.0', '^1.2.0', false],
    ['2.0.0-beta', '^1.2.0', false],
    ['1.1.9', '^1.2.0', false],
    ['0.2.5', '^0.2.0', true],
    ['0.3.0', '^0.2.0', false],
    ['1.2.9', '~1.2.0', true],
    ['1.3.0', '~1.2.0', false],
    ['1.5.0', '>=1.0.0 <2.0.0', true],
    ['2.0.0', '>=1.0.0 <2.0.0', false],
    ['3.1.0', '^1.0.0 || ^3.0.0', true],
    ['2.0.0-beta.1', '>=2.0.0', false],
    ['2.0.0-beta.1', '>=2.0.0-alpha', true],
  ];
  for (const [version, range, expected] of cases) {
    test(`${version} ${expected ? 'satisfies' : 'misses'} ${range}`, () => {
      expect(satisfies(version, range)).toBe(expected);
    });
  }

  test('rejects malformed ranges', () => {
    for (const range of ['', '^', '1.2', '>= x', '^1.0.0 ||']) expect(isValidRange(range), range).toBe(false);
  });
});
