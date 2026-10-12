import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Keystone review (#555): every rule finds what it protects against, and nothing in a clean change.
type File = { filename: string; status?: string; additions?: number; deletions?: number; patch?: string };
type Finding = { rule: string; severity: string; file?: string; message: string };
const load = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/review-rules.mjs')).href)) as {
    review: (pr: { title: string; body: string; files: File[] }) => Finding[];
    capabilitiesOf: (files: File[]) => string[];
    reviewComment: (findings: Finding[], capabilities: string[]) => string;
  };
const plus = (...lines: string[]) => lines.map((l) => `+${l}`).join('\n');
const rules = (findings: Finding[]) => findings.map((f) => f.rule);

test('a clean change has no findings and names its capabilities', async () => {
  const { review, capabilitiesOf, reviewComment } = await load();
  const files = [
    { filename: 'src/modules/web/lens.ts', patch: plus('export const x = 1;'), additions: 1 },
    { filename: 'tests/modules/web/lens.spec.ts', patch: plus("test('x', () => {});"), additions: 1 },
    { filename: 'CHANGELOG.md', patch: plus('- x'), additions: 1 },
  ];
  const findings = review({ title: 'feat: a lens', body: 'Closes #1', files });
  expect(findings).toEqual([]);
  expect(capabilitiesOf(files)).toEqual(['capability:web']);
  expect(reviewComment(findings, ['capability:web'])).toContain('No findings');
});

test('policy breaches are errors: title, card, attribution, secrets, client names, focused tests', async () => {
  const { review } = await load();
  const findings = review({
    title: 'add stuff',
    body: 'no card',
    files: [
      {
        filename: 'src/core/run.ts',
        patch: plus('// acme special case', "const password = 'hunter2hunter2';"),
      },
      { filename: 'scripts/x.mjs', patch: plus('Co-Authored-By: someone') },
      {
        filename: 'tests/core/x.spec.ts',
        patch: plus("test.only('x', () => {});", 'await page.waitForTimeout(500);'),
      },
    ],
  });
  expect(new Set(rules(findings.filter((f) => f.severity === 'error')))).toEqual(
    new Set(['KR-01', 'KR-02', 'KR-06', 'KR-07', 'KR-08', 'KR-09']),
  );
  expect(rules(findings)).toEqual(expect.arrayContaining(['KR-04', 'KR-05']));
  expect(findings.find((f) => f.message.includes('waitForTimeout'))?.severity).toBe('warning');
});

test('attribution means a trailer line, not the words inside code or a test', async () => {
  const { review } = await load();
  const files = [
    { filename: 'scripts/lib/x.mjs', patch: plus('const ATTRIBUTION = /Co-Authored-By:|Generated with /i;') },
    { filename: 'tests/core/x.spec.ts', patch: plus("expect(lines).not.toContain('Co-Authored-By: x');") },
    { filename: 'CHANGELOG.md', patch: plus('- x') },
  ];
  expect(rules(review({ title: 'feat: x', body: 'Closes #1', files }))).not.toContain('KR-06');
});

test('sample violations inside strings are fixtures, not findings', async () => {
  const { review } = await load();
  const files = [
    {
      filename: 'tests/core/y.spec.ts',
      patch: plus(
        "const fixture = \"test.only('x', () => {}); await page.waitForTimeout(5); password = 'hunter2hunter2'\";",
      ),
    },
    { filename: 'CHANGELOG.md', patch: plus('- y') },
  ];
  expect(rules(review({ title: 'test: y', body: 'Closes #1', files }))).toEqual([]);
});

test('code without tests, product chapters without a version and new modules without a lifecycle are flagged', async () => {
  const { review } = await load();
  const findings = review({
    title: 'feat: m',
    body: 'Part of #2',
    files: [
      {
        filename: 'src/modules/new/module.ts',
        status: 'added',
        patch: plus("export const m = defineModule({ name: 'new' });"),
      },
      { filename: 'docs/product/srs.md', patch: plus('| X-1 | y | Built |') },
      { filename: 'CHANGELOG.md', patch: plus('- m') },
    ],
  });
  expect(rules(findings)).toEqual(expect.arrayContaining(['KR-03', 'KR-11', 'KR-12']));
});
