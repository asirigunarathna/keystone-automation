import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const gate = (reports: string, summary: object) => {
  fs.mkdirSync(reports, { recursive: true });
  fs.writeFileSync(path.join(reports, 'summary.json'), JSON.stringify(summary));
  const res = spawnSync('node', [path.join(PROJECT_ROOT, 'scripts/gate.mjs'), '--reports', reports], {
    encoding: 'utf8',
  });
  return { status: res.status, md: fs.readFileSync(path.join(reports, 'gate.md'), 'utf8') };
};
const base = {
  client: 'acme',
  env: 'staging',
  status: 'passed',
  counts: { passed: 10, failed: 0, flaky: 0, skipped: 0 },
  failures: [],
};

test('a clean run is GO (#276)', ({}, t) => {
  expect(gate(t.outputPath('r'), base)).toMatchObject({
    status: 0,
    md: expect.stringContaining('# Release gate: GO'),
  });
});

test('a run where nothing executed is never GO (#421)', ({}, t) => {
  const r = gate(t.outputPath('r'), { ...base, counts: { passed: 0, failed: 0, flaky: 0, skipped: 4 } });
  expect(r.status).toBe(0);
  expect(r.md).toContain('# Release gate: CONDITIONAL');
  expect(r.md).toContain('- no cases executed in this run: nothing evidences this release');
});

test('open risks make it CONDITIONAL with the risks to accept', ({}, t) => {
  const r = gate(t.outputPath('r'), {
    ...base,
    counts: { ...base.counts, flaky: 1 },
    knownFailures: ['Petstore login returns text'],
  });
  expect(r.status).toBe(0);
  expect(r.md).toContain('# Release gate: CONDITIONAL');
  expect(r.md).toContain('- 1 known product defect(s) still open');
});

test('failures, failing requirements or high security findings are NO-GO and block (exit 1)', ({}, t) => {
  const r = gate(t.outputPath('r'), {
    ...base,
    status: 'failed',
    counts: { ...base.counts, failed: 1 },
    failures: [{ title: 'Checkout › pays' }],
    requirements: [{ id: 'ORD-12', status: 'failed' }],
    perf: ['security: http://shop — 1 high, 0 medium, 0 low (fails on high; 0 accepted)'],
  });
  expect(r.status).toBe(1);
  expect(r.md).toContain('- 1 failed case(s): Checkout › pays');
  expect(r.md).toContain('- requirement ORD-12 failing');
  expect(r.md).toContain('- security: http://shop — 1 high');
});
