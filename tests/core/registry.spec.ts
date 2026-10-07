import { expect, test } from '@playwright/test';
import { defineModule, FrameworkError, listModules, useModule } from '../../src/core';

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
});
