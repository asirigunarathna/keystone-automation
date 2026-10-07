import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { loadConfig, PROJECT_ROOT, resetConfigCache } from '../../src/core';

test.describe('sustainability defaults', () => {
  test.afterEach(() => resetConfigCache());

  test('lean profile applies when a client sets nothing', () => {
    resetConfigCache();
    expect(loadConfig().sustainability).toEqual({
      maxFailures: 10,
      retries: 1,
      artifacts: 'on-failure',
      video: false,
      skipQuarantined: true,
      agentSummary: { maxFailures: 10, maxErrorChars: 600 },
    });
  });
});

test.describe('public API', () => {
  test('src/index.ts composes every module', () => {
    const index = fs.readFileSync(path.join(PROJECT_ROOT, 'src/index.ts'), 'utf8');
    const modules = fs.readdirSync(path.join(PROJECT_ROOT, 'src/modules'));
    for (const m of modules) expect(index, `module "${m}"`).toContain(`export * from './modules/${m}';`);
  });
});
