import { expect, test } from '@playwright/test';
import { enabledLenses, FrameworkError, registerLens } from '../../src/core';

test('no lenses unless configured or requested', () => {
  expect(enabledLenses({ lenses: {} }, undefined)).toEqual([]);
});

test('an unknown lens fails fast (#74)', () => {
  expect(() => enabledLenses({ lenses: {} }, 'no-such-lens')).toThrow(/Lens "no-such-lens" is not available/);
});

test('a lens name cannot be claimed by two modules', () => {
  const inspect = async () => [];
  registerLens({ name: 'selftest-lens', module: 'one', inspect });
  expect(() => registerLens({ name: 'selftest-lens', module: 'two', inspect })).toThrow(FrameworkError);
});
