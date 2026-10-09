import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// The rule base and its audit are IP: present in the Keystone repo, absent in client exports.
const tool = path.join(PROJECT_ROOT, 'scripts/rules-audit.mjs');
test.skip(!fs.existsSync(tool), 'rule audit not present');

type Row = { id: string; status: string; note: string };
type Audit = { audit: (input: object) => Row[] };
const load = async () => (await import(pathToFileURL(tool).href)) as Audit;

const rule = (id: string, level: string, enforcement: { kind: string; ref: string }[]) => ({
  id,
  level,
  title: `rule ${id}`,
  enforcement,
});
const rules = [
  rule('STR-008', 'must', [
    { kind: 'check', ref: 'profile plan check (#381)' },
    { kind: 'gate', ref: 'release gate (#276)' },
  ]),
  rule('DEF-006', 'must', [{ kind: 'check', ref: 'defect record check (#384)' }]),
  rule('STR-006', 'must', [{ kind: 'doc', ref: 'TEST-STRATEGY.md approach' }]),
  rule('STR-015', 'must', [{ kind: 'doc', ref: 'TEST-STRATEGY.md lifecycle' }]),
  rule('AUT-004', 'must', [{ kind: 'lint', ref: 'ban waitForTimeout' }]),
  rule('STR-009', 'should', [{ kind: 'doc', ref: 'approach' }]),
];
const files: Record<string, string> = {
  'client:TEST-STRATEGY.md':
    '## Planning gaps\n\n- None: the plan carries everything the applicable rules check.\n',
  'reports/gate.md': '# Release gate: NO-GO\n',
  'reports/defects.md':
    '## Findings\n\n- None: every record follows the lifecycle, severity, priority and root-cause rules.\n',
};

test.describe('rule audit (#392)', () => {
  test('classifies each applicable must rule by its evidence for the release', async () => {
    const { audit } = await load();
    const rows = audit({
      rules,
      applicable: rules.map((r) => r.id),
      release: 'v1.2.0',
      reviews: [
        { rule: 'STR-006', release: 'v1.2.0', by: 'QA lead', date: '2026-10-01', note: 'principles in plan' },
      ],
      read: (key: string) => files[key],
    });
    const status = Object.fromEntries(rows.map((r) => [r.id, r.status]));
    expect(status).toEqual({
      'STR-008': 'nonconformance', // the plan passes but the gate says NO-GO: failing evidence wins
      'DEF-006': 'evidenced',
      'STR-006': 'reviewed',
      'STR-015': 'nonconformance', // doc only, no review recorded
      'AUT-004': 'control',
    });
    expect(rows.find((r) => r.id === 'STR-008')?.note).toBe('gate NO-GO');
  });

  test('a review for another release is not evidence for this one', async () => {
    const { audit } = await load();
    const [row] = audit({
      rules: [rules[2]],
      applicable: ['STR-006'],
      release: 'v1.3.0',
      reviews: [{ rule: 'STR-006', release: 'v1.2.0', by: 'QA lead', date: '2026-10-01', note: 'old' }],
      read: () => undefined,
    });
    expect(row?.status).toBe('nonconformance');
  });
});
