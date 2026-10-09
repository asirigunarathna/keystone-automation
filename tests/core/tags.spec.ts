import { expect, test } from '@playwright/test';
import { assertValidTags, FrameworkError, tagProblems } from '../../src/core';

test.describe('tag taxonomy (ADR 0009)', () => {
  test('accepts suites, features, layers, domains and traceability ids', () => {
    expect(tagProblems(['@smoke', '@regression', '@domain:orders', '@req:ORD-12', '@tc:TC-310'])).toEqual([]);
    expect(tagProblems(['@feature:checkout', '@layer:L4'])).toEqual([]);
    expect(tagProblems(['@e2e', '@quarantine'])).toEqual([]);
    expect(tagProblems(['@regression', '@technique:boundary-value', '@risk:payment-failure'])).toEqual([]);
    expect(tagProblems(['@regression', '@technique:guesswork'])).toEqual([
      { tag: '@technique:guesswork', reason: 'invalid value for @technique' },
    ]);
  });

  test('requires a suite tag', () => {
    expect(tagProblems(['@domain:orders']).map((p) => p.tag)).toEqual(['(none)']);
    expect(tagProblems([]).map((p) => p.tag)).toEqual(['(none)']);
  });

  test('rejects unknown tags and malformed values', () => {
    const tags = tagProblems(['@smoke', '@smok', '@layer:L5', '@domain:Orders', '@owner:me']).map(
      (p) => p.tag,
    );
    expect(tags).toEqual(['@smok', '@layer:L5', '@domain:Orders', '@owner:me']);
  });

  test('allows at most one domain and one layer', () => {
    const reasons = tagProblems(['@smoke', '@domain:a', '@domain:b', '@layer:L1', '@layer:L2']).map(
      (p) => p.reason,
    );
    expect(reasons).toEqual(['at most one @domain tag', 'at most one @layer tag']);
  });

  test('assertValidTags throws TAG_INVALID naming every problem', () => {
    try {
      assertValidTags(['@smok'], 'checkout › pays');
      throw new Error('expected a FrameworkError');
    } catch (e) {
      expect(e).toBeInstanceOf(FrameworkError);
      expect((e as FrameworkError).code).toBe('TAG_INVALID');
      expect((e as FrameworkError).message).toContain('@smok');
      expect((e as FrameworkError).message).toContain('checkout › pays');
    }
  });
});
