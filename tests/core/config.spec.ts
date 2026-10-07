import { expect, test } from '@playwright/test';
import { deepMerge, FrameworkError, loadConfig, resetConfigCache } from '../../src/core';

test.describe('configuration', () => {
  test.afterEach(() => {
    delete process.env.WEB_BASE_URL;
    resetConfigCache();
  });

  test('deepMerge merges objects and replaces scalars/arrays', () => {
    const merged = deepMerge({ a: { b: 1, c: [1] }, d: 'x' }, { a: { c: [2] }, d: undefined, e: true });
    expect(merged).toEqual({ a: { b: 1, c: [2] }, d: 'x', e: true });
  });

  test('applies schema defaults and env overrides', () => {
    process.env.WEB_BASE_URL = 'https://override.example/';
    resetConfigCache();
    const config = loadConfig();
    expect(config.web?.baseUrl).toBe('https://override.example/');
    expect(config.web?.defaultTimeoutMs).toBe(10_000);
  });

  test('module entries get schema defaults merged with client options', () => {
    resetConfigCache();
    const config = loadConfig();
    test.skip(config.client !== 'demo', 'asserts the demo client options');
    expect(config.modules.web).toEqual({ enabled: true, pageReadyBudgetMs: 5_000 });
  });

  test('fails clearly for an unknown client', () => {
    const previous = process.env.CLIENT;
    process.env.CLIENT = 'does-not-exist';
    resetConfigCache();
    try {
      expect(() => loadConfig()).toThrow(FrameworkError);
    } finally {
      if (previous === undefined) delete process.env.CLIENT;
      else process.env.CLIENT = previous;
    }
  });
});
