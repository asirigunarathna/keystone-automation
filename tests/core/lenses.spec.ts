import { expect, test } from '@playwright/test';
import { enabledLenses, FrameworkError, listLenses, registerLens } from '../../src/core';
import '../../src/modules/a11y';
import '../../src/modules/render';
import '../../src/modules/responsive';

test('lens modules register their lenses (#74)', () => {
  expect(listLenses().map((l) => l.name)).toEqual(expect.arrayContaining(['a11y', 'render', 'responsive']));
});

test('enabled lenses: client config, plus KEYSTONE_LENSES in report mode', () => {
  const on = enabledLenses({ lenses: { render: { enforce: true, options: {} } } }, 'a11y, render');
  expect(on.map(({ lens, settings }) => [lens.name, settings.enforce])).toEqual([
    ['render', true],
    ['a11y', false],
  ]);
  expect(enabledLenses({ lenses: {} }, undefined)).toEqual([]);
});

test('an unknown lens fails fast and names the available ones', () => {
  expect(() => enabledLenses({ lenses: {} }, 'visual')).toThrow(
    /Lens "visual" is not available; known: .*a11y/,
  );
});

test('a lens name cannot be claimed by two modules', () => {
  const inspect = async () => [];
  registerLens({ name: 'selftest-lens', module: 'one', inspect });
  expect(() => registerLens({ name: 'selftest-lens', module: 'two', inspect })).toThrow(FrameworkError);
});
