import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const tool = path.join(PROJECT_ROOT, 'scripts/defects.mjs');
test.skip(!fs.existsSync(tool), 'defects tool not present');

type Finding = { rule: string; id: string; finding: string };
type DefectsTool = {
  checkDefects: (defects: object[]) => Finding[];
  defectsFileSchema: { parse: (v: unknown) => { defects: object[] } };
  traceDefects: (input: { defects: object[]; cases: object[]; knownFailures?: object[] }) => {
    defects: {
      id: string;
      verdict: string;
      links: { case: string; status: string; via: string; evidence: string[] }[];
    }[];
    untracked: { case: string; error: string }[];
  };
};
const load = async () => (await import(pathToFileURL(tool).href)) as DefectsTool;

const base = { title: 'Card payment declined twice', opened: '2026-09-01' };

test.describe('defect record check (#384)', () => {
  test('a complete closed record passes', async () => {
    const { checkDefects, defectsFileSchema } = await load();
    const { defects } = defectsFileSchema.parse({
      defects: [
        {
          ...base,
          id: 'D-1',
          state: 'closed',
          owner: 'QA lead',
          severity: 'high',
          priority: 'p1',
          foundIn: 'system-test',
          introducedIn: 'code',
          rootCause: 'code',
          closed: '2026-09-03',
        },
      ],
    });
    expect(checkDefects(defects)).toEqual([]);
  });

  test('lifecycle, severity and priority, and root-cause gaps are reported against their rules', async () => {
    const { checkDefects, defectsFileSchema } = await load();
    const { defects } = defectsFileSchema.parse({
      defects: [
        { ...base, id: 'D-2', state: 'rejected', severity: 'low', priority: 'p4', foundIn: 'acceptance' },
        { ...base, id: 'D-3', state: 'open', owner: 'Dev lead', foundIn: 'system-test' },
        {
          ...base,
          id: 'D-4',
          state: 'closed',
          owner: 'Dev lead',
          severity: 'critical',
          priority: 'p1',
          foundIn: 'production',
          introducedIn: 'design',
          rootCause: 'design',
          closed: '2026-09-02',
        },
      ],
    });
    const got = checkDefects(defects).map((f) => `${f.rule} ${f.id}: ${f.finding}`);
    expect(got).toEqual([
      'DEF-006 D-2: no owner in state rejected',
      'DEF-006 D-2: rejected without a reason',
      'DEF-007 D-3: no severity (set by testing)',
      'DEF-007 D-3: no priority (set by the business in triage)',
      'DEF-008 D-4: escaped high or critical defect without a blameless review link',
    ]);
  });

  test('a phase introduced after the phase found is impossible', async () => {
    const { checkDefects, defectsFileSchema } = await load();
    const { defects } = defectsFileSchema.parse({
      defects: [
        {
          ...base,
          id: 'D-5',
          state: 'open',
          owner: 'QA lead',
          severity: 'medium',
          priority: 'p3',
          foundIn: 'code',
          introducedIn: 'production',
        },
      ],
    });
    expect(checkDefects(defects)).toContainEqual(
      expect.objectContaining({
        rule: 'DEF-008',
        finding: 'introduced in production after it was found in code',
      }),
    );
  });
});

test('defects are traced both ways: cases, outcome, evidence, ticket and the failures nobody tracks (#485)', async () => {
  const { traceDefects } = await load();
  const ticket = { key: '#12', url: 'https://forge.example.test/acme/forge/issues/12' };
  const d = (id: string, state: string) => ({ ...base, id, state });
  const kase = (title: string, status: string, tags: string[] = [], extra: object = {}) => ({
    title,
    status,
    tags,
    artifacts: [],
    ...extra,
  });
  const failed = (title: string) => ({ error: { message: `${title} failed\n  at stack` } });
  const { defects, untracked } = traceDefects({
    defects: [
      { ...d('ACME-1', 'open'), ticket },
      d('ACME-2', 'open'),
      d('ACME-3', 'closed'),
      d('ACME-4', 'new'),
      d('ACME-5', 'fixed'),
      d('ACME-6', 'rejected'),
    ],
    cases: [
      kase('rejects zero quantity', 'failed', ['@bug:ACME-1'], {
        ...failed('rejects zero quantity'),
        artifacts: [{ kind: 'trace', name: 'trace', path: 'reports/rejects zero quantity.zip' }],
      }),
      kase('rejects a status outside the contract', 'passed'),
      kase('inventory survives an order without status', 'failed', ['@bug:acme-3'], failed('inventory')),
      kase('deletes a pet', 'passed', ['@bug:ACME-5']),
      kase('sign-up page is accessible', 'failed', [], failed('sign-up page is accessible')),
    ],
    knownFailures: [
      {
        case: 'status outside',
        contains: true,
        bug: 'https://old/issues/2',
        reason: 'Accepts any status (ACME-2).',
      },
    ],
  });
  const verdict = Object.fromEntries(defects.map((x) => [x.id, x.verdict]));
  expect(verdict).toEqual({
    'ACME-1': 'reproduced',
    'ACME-2': 're-verify: its cases now pass',
    'ACME-3': 'regressed: reopen',
    'ACME-4': 'no reproducing case',
    'ACME-5': 'verified: cases pass',
  }); // ACME-6 was rejected: not a defect
  expect(defects[0]).toMatchObject({
    ticket,
    links: [
      {
        case: 'rejects zero quantity',
        status: 'failed',
        via: 'tag',
        evidence: ['reports/rejects zero quantity.zip'],
      },
    ],
  });
  expect(defects[1]!.links[0]!.via).toBe('known-failure');
  expect(untracked).toEqual([
    { case: 'sign-up page is accessible', error: 'sign-up page is accessible failed' },
  ]);
});
