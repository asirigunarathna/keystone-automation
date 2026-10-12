import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Keystone's SRS can claim only what its tests prove (#536).
const SRS = `| Id | Requirement | Status | Cards |
| -- | -- | -- | -- |
| GEN-1 | Generate a framework | Built | #1 |
| GEN-2 | Guided CLI | Missing | #2 |
| ENG-1 | Rule base | Partial | #3 |
| NFR-4 | No paid plans | Built (policy) | — |
`;
const JUNIT = `<testsuites><testsuite name="tests/core/a.spec.ts" tests="3" failures="0" errors="0"></testsuite>
<testsuite name="tests/core/b.spec.ts" tests="2" failures="1" errors="0"></testsuite></testsuites>`;

function check(t: { outputPath: (p: string) => string }, evidence: object) {
  const file = (name: string, text: string) => {
    fs.writeFileSync(t.outputPath(name), text);
    return t.outputPath(name);
  };
  const args = [
    '--srs',
    file('srs.md', SRS),
    '--junit',
    file('junit.xml', JUNIT),
    '--evidence',
    file('e.json', JSON.stringify(evidence)),
    '--out',
    t.outputPath('out'),
  ];
  const run = spawnSync(
    process.execPath,
    [path.join(PROJECT_ROOT, 'scripts/srs-status.mjs'), '--check', ...args],
    { encoding: 'utf8' },
  );
  return {
    status: run.status,
    stderr: run.stderr,
    report: fs.readFileSync(t.outputPath('out/srs-status.md'), 'utf8'),
  };
}

test('a claim with passing evidence, a policy claim and an unclaimed requirement pass', ({}, t) => {
  const run = check(t, {
    evidence: { 'GEN-1': ['tests/core/a.spec.ts'], 'ENG-1': ['tests/core/a.spec.ts'] },
    policy: { 'NFR-4': 'principle' },
  });
  expect(run.status).toBe(0);
  expect(run.report).toContain('| GEN-1 | Built | proven by tests | 3 tests in 1 file(s) |');
  expect(run.report).toContain('| NFR-4 | Built (policy) | proven by policy | principle |');
});

test('a claim without evidence, with failing evidence, or with evidence that never ran fails the check', ({}, t) => {
  const run = check(t, {
    evidence: {
      'GEN-1': ['tests/core/b.spec.ts'],
      'ENG-1': ['tests/core/gone.spec.ts'],
      'XYZ-9': ['tests/core/a.spec.ts'],
    },
  });
  expect(run.status).toBe(1);
  expect(run.stderr).toContain('GEN-1: failing evidence tests/core/b.spec.ts');
  expect(run.stderr).toContain('ENG-1: no results for tests/core/gone.spec.ts');
  expect(run.stderr).toContain('NFR-4 claims Built (policy) with no evidence');
  expect(run.stderr).toContain('XYZ-9: evidence for a requirement the SRS does not have');
  expect(run.report).toContain('| GEN-1 | Built | NOT PROVEN |');
});
