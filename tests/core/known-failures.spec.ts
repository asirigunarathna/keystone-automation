import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { FrameworkError, loadKnownFailures, matchKnownFailure, type KnownFailure } from '../../src/core';

const entry = (over: Partial<KnownFailure> = {}): KnownFailure => ({
  case: 'orders › pays with a saved card',
  contains: false,
  envs: ['qa'],
  bug: 'ORD-42',
  reason: 'gateway sandbox rejects saved cards',
  reviewedBy: 'qa lead',
  expires: '2099-12-31',
  enabled: true,
  ...over,
});

test.describe('known-failures registry (#256)', () => {
  test('matches exact titles per environment', () => {
    expect(matchKnownFailure([entry()], 'orders › pays with a saved card', 'qa')?.bug).toBe('ORD-42');
    expect(matchKnownFailure([entry()], 'orders › pays with a saved card', 'stage')).toBeUndefined();
    expect(matchKnownFailure([entry({ envs: ['*'] })], 'orders › pays with a saved card', 'stage')?.bug).toBe(
      'ORD-42',
    );
  });

  test('matches substrings only when contains is set', () => {
    expect(
      matchKnownFailure([entry({ case: 'saved card' })], 'orders › pays with a saved card', 'qa'),
    ).toBeUndefined();
    expect(
      matchKnownFailure(
        [entry({ case: 'saved card', contains: true })],
        'orders › pays with a saved card',
        'qa',
      )?.bug,
    ).toBe('ORD-42');
  });

  test('ignores disabled and expired entries, forcing a review', () => {
    expect(
      matchKnownFailure([entry({ enabled: false })], 'orders › pays with a saved card', 'qa'),
    ).toBeUndefined();
    expect(
      matchKnownFailure(
        [entry({ expires: '2026-01-01' })],
        'orders › pays with a saved card',
        'qa',
        '2026-06-01',
      ),
    ).toBeUndefined();
  });

  test('validates the registry file and treats a missing file as empty', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-kf-'));
    expect(loadKnownFailures('nobody', dir)).toEqual([]);
    fs.mkdirSync(path.join(dir, 'acme'));
    fs.writeFileSync(
      path.join(dir, 'acme/known-failures.json'),
      JSON.stringify({ failures: [{ case: 'x' }] }),
    );
    expect(() => loadKnownFailures('acme', dir)).toThrow(FrameworkError);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
