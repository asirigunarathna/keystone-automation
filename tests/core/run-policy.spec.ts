import { expect, test } from '@playwright/test';
import { DEFAULT_RUN_POLICY, FrameworkError, resolveRunPolicy } from '../../src/core';
import { runPolicySchema } from '../../src/core/run-policy';

test.describe('run policy (#80)', () => {
  test('defaults are cheap early and complete at shared gates', () => {
    expect(resolveRunPolicy(undefined, 'pre-push')).toMatchObject({ target: 'local', grep: undefined });
    expect(resolveRunPolicy(undefined, 'pre-stage').target).toBe('container');
    expect(resolveRunPolicy(undefined, 'stage').grep).toBeUndefined();
    expect(Object.keys(DEFAULT_RUN_POLICY)).toEqual([
      'pre-push',
      'pr',
      'pre-stage',
      'stage',
      'main',
      'nightly',
      'monitor',
      'deploy',
    ]);
  });

  test('grep matches whole tags only', () => {
    const { grep } = resolveRunPolicy(undefined, 'pr');
    expect(grep?.test('checkout pays @smoke @domain:orders')).toBe(true);
    expect(grep?.test('checkout pays @sanity')).toBe(true);
    expect(grep?.test('checkout pays @regression')).toBe(false);
    expect(grep?.test('checkout pays @smoke-ish')).toBe(false);
  });

  test('client entries override defaults and may add triggers', () => {
    const policy = runPolicySchema.parse({
      main: { tags: ['@e2e'], target: 'cloud' },
      'release-candidate': { tags: ['@regression', '@domain:orders'], target: 'container' },
    });
    expect(resolveRunPolicy(policy, 'main').grep?.test('x @e2e')).toBe(true);
    expect(resolveRunPolicy(policy, 'release-candidate').target).toBe('container');
    expect(resolveRunPolicy(policy, 'pr').grep?.test('x @smoke')).toBe(true);
  });

  test('rejects unknown tags and unknown triggers', () => {
    expect(runPolicySchema.safeParse({ pr: { tags: ['@smok'], target: 'cloud' } }).success).toBe(false);
    try {
      resolveRunPolicy(undefined, 'weekly');
      throw new Error('expected a FrameworkError');
    } catch (e) {
      expect((e as FrameworkError).code).toBe('RUN_TRIGGER_UNKNOWN');
    }
  });
});
