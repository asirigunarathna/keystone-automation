import { expect, test } from '@playwright/test';
import { enabledLenses, listLenses } from '../../../src/core';
import '../../../src/modules/a11y';
import '../../../src/modules/render';
import '../../../src/modules/responsive';

test('lens modules register their lenses (#74)', () => {
  expect(listLenses().map((l) => l.name)).toEqual(expect.arrayContaining(['a11y', 'render', 'responsive']));
});

test('enabled lenses: client config, plus KEYSTONE_LENSES in report mode', () => {
  const on = enabledLenses({ lenses: { render: { enforce: true, options: {} } } }, 'a11y, render');
  expect(on.map(({ lens, settings }) => [lens.name, settings.enforce])).toEqual([
    ['render', true],
    ['a11y', false],
  ]);
});
