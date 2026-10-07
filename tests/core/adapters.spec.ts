import { expect, test } from '@playwright/test';
import {
  defineAdapter,
  FrameworkError,
  listAdapters,
  resolveAdapters,
  resolveSecrets,
  useAdapter,
  type AdapterDescriptor,
} from '../../src/core';

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return e instanceof FrameworkError ? e.code : 'UNEXPECTED';
  }
  return undefined;
};

const reporter = (name: string, extra: Partial<AdapterDescriptor<'reporter'>> = {}) =>
  defineAdapter({
    name,
    kind: 'reporter',
    version: '1.0.0',
    status: 'stable',
    description: 'x',
    create: () => ({ onRunEnd: () => undefined }),
    ...extra,
  });

test.describe('adapter registry', () => {
  test('registers adapters with the module lifecycle rules', () => {
    reporter('a-ok');
    expect(listAdapters().find((a) => a.name === 'a-ok')).toMatchObject({
      kind: 'reporter',
      version: '1.0.0',
    });
    expect(listAdapters().find((a) => a.name === 'a-ok')).not.toHaveProperty('create');
    expect(codeOf(() => reporter('A_bad'))).toBe('ADAPTER_INVALID');
    expect(codeOf(() => reporter('a-dep', { status: 'deprecated' }))).toBe('ADAPTER_INVALID');
    expect(codeOf(() => reporter('a-ok', { version: '2.0.0' }))).toBe('ADAPTER_CONFLICT');
  });

  test('guards use: unknown, wrong kind, retired, disabled', () => {
    reporter('a-ret', { status: 'retired', replacedBy: 'a-ok' });
    reporter('a-off');
    const config = { adapters: { 'a-off': { enabled: false, options: {} } } };
    expect(codeOf(() => useAdapter('reporter', 'nope', config))).toBe('ADAPTER_NOT_FOUND');
    expect(codeOf(() => useAdapter('notifier', 'a-off', config))).toBe('ADAPTER_KIND_MISMATCH');
    expect(codeOf(() => useAdapter('reporter', 'a-ret', config))).toBe('ADAPTER_RETIRED');
    expect(codeOf(() => useAdapter('reporter', 'a-off', config))).toBe('ADAPTER_DISABLED');
  });

  test('resolves only enabled adapters of the requested kind and passes options', () => {
    let seen: unknown;
    reporter('a-opts', {
      create: ({ options }) => {
        seen = options;
        return { onRunEnd: () => undefined };
      },
    });
    const config = {
      adapters: {
        'a-opts': { enabled: true, options: { dir: 'out' } },
        'a-off2': { enabled: false, options: {} },
      },
    };
    reporter('a-off2');
    expect(resolveAdapters('reporter', config).map((a) => a.name)).toEqual(['a-opts']);
    expect(resolveAdapters('notifier', config)).toEqual([]);
    expect(seen).toEqual({ dir: 'out' });
  });

  test('chains secrets adapters before process env', async () => {
    defineAdapter({
      name: 's-vault',
      kind: 'secrets',
      version: '1.0.0',
      status: 'stable',
      description: 'x',
      create: () => ({ get: (key) => (key === 'TOKEN' ? 'from-vault' : undefined) }),
    });
    process.env.KS_ONLY_IN_ENV = 'from-env';
    try {
      const secrets = resolveSecrets({ adapters: { 's-vault': { enabled: true, options: {} } } });
      expect(await secrets.get('TOKEN')).toBe('from-vault');
      expect(await secrets.get('KS_ONLY_IN_ENV')).toBe('from-env');
      expect(await secrets.get('KS_MISSING')).toBeUndefined();
    } finally {
      delete process.env.KS_ONLY_IN_ENV;
    }
  });
});
