import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Page-object conformance (#617): the defects found across projects before any test fails on them.
type Finding = { kind: string; severity: string; pageObject: string; message: string };
const lib = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/ui-conformance.mjs')).href)) as {
    conformanceFindings: (records: object[]) => Finding[];
  };
const run = (project: string, ready: boolean, locators: Record<string, number> = {}) => ({
  project,
  results: [{ file: 'domains/a/ui/header.ts', pageObject: 'Header', path: './', ready, locators }],
});

test('a page ready on desktop but not on a phone is a viewport error', async () => {
  const { conformanceFindings } = await lib();
  const f = conformanceFindings([run('web-chromium', true), run('mobile-pixel-7', false)]);
  expect(f).toEqual([
    expect.objectContaining({
      kind: 'viewport',
      severity: 'error',
      message: expect.stringContaining('ready on web-chromium but not on mobile-pixel-7'),
    }),
  ]);
});

test('a locator matching several elements is an error; one matching nothing anywhere is a warning', async () => {
  const { conformanceFindings } = await lib();
  const f = conformanceFindings([
    run('web-chromium', true, { price: 3, basket: 1, promo: 0 }),
    run('mobile-pixel-7', true, { price: 1, basket: 1, promo: 0 }),
  ]);
  expect(f.map((x) => `${x.severity} ${x.kind} ${x.message}`)).toEqual([
    'error ambiguous price matches 3 elements on web-chromium: scope it to one',
    'warning missing promo matches nothing where the page is ready (web-chromium, mobile-pixel-7)',
  ]);
});

test('a page not ready anywhere is consistent, not a viewport finding', async () => {
  const { conformanceFindings } = await lib();
  expect(conformanceFindings([run('web-chromium', false), run('mobile-pixel-7', false)])).toEqual([]);
});
