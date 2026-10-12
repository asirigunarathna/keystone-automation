import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Keystone 360 (#542): one page, past, present and future; a source it cannot read is named, never shown as zero.
test('the dashboard renders every section and links each number to its source', ({}, t) => {
  const out = t.outputPath('keystone-360.html');
  const run = spawnSync(process.execPath, [path.join(PROJECT_ROOT, 'scripts/dashboard.mjs'), '--out', out], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
  });
  expect(run.status, run.stderr).toBe(0);
  const html = fs.readFileSync(out, 'utf8');
  for (const section of [
    'Now',
    'Delivery flow (DORA for the IP)',
    'Past',
    'Future: plan and forecast',
    'Product thinking',
  ])
    expect(html).toContain(`<h2>${section}</h2>`);
  expect(html).toContain('requirements proven by tests');
  expect(html).toContain('tools in the landscape');
  expect((html.match(/<a class="tile/g) ?? []).length).toBeGreaterThanOrEqual(10);
  expect(html).not.toMatch(/undefined|NaN/);
});
