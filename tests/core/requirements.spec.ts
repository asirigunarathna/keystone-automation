import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Requirement verification ledger (#535, TRC-7, TRC-8): verdicts come from executed evidence in the
// required environment only; a link, a tag or a commit alone never verifies a criterion.
type Verdict = { verdict: string; why?: string; evidence: { defect: string | null }[] };
type Lib = {
  parseStory: (t: object) => { requirement: string; criteria: { id: string; text: string }[] };
  criterionVerdict: (story: object, context: object) => Verdict;
  requirementVerdict: (v: string[]) => string;
  ledger: (
    tickets: object[],
    context: object,
  ) => { byRequirement: Record<string, number>; byCriterion: Record<string, number> };
};
const lib = (): Promise<Lib> =>
  import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/requirement-verdicts.mjs')).href) as Promise<Lib>;

const run = {
  id: 'r1',
  at: '2026-10-12T12:00:00Z',
  env: 'local',
  requiredEnv: 'local',
  envOk: true,
  commit: 'abc',
};
const story = {
  requirement: 'ORD-1',
  criterion: { id: 'AC-1', text: 'x' },
  updatedAt: '2026-10-11T00:00:00Z',
};
const kase = (status: string, tag = '@ac:ORD-1/AC-1') => ({
  title: `case ${status}`,
  tags: [tag],
  status,
  steps: [],
});
const context = (over: object = {}) => ({ run, cases: [], codeLinks: {}, defectOf: () => 'ACME-1', ...over });

test('a story gives its requirement id and acceptance criteria', async () => {
  const { parseStory } = await lib();
  const s = parseStory({
    key: '#4',
    title: 'Place an order',
    description:
      'Requirement: ORD-1\n\nAcceptance criteria:\n- AC-1: an order is stored\n- [x] AC-2. stock drops\nnotes',
  });
  expect(s.requirement).toBe('ORD-1');
  expect(s.criteria).toEqual([
    { id: 'AC-1', text: 'an order is stored' },
    { id: 'AC-2', text: 'stock drops' },
  ]);
  expect(parseStory({ key: '#5', title: 't', description: '' }).requirement).toBe('#5');
});

test('only executed cases in the required environment verify a criterion', async () => {
  const { criterionVerdict } = await lib();
  expect(criterionVerdict(story, context({ cases: [kase('passed')] })).verdict).toBe('Verified');
  const failing = criterionVerdict(story, context({ cases: [kase('passed'), kase('failed')] }));
  expect(failing.verdict).toBe('Failing');
  expect(failing.evidence.map((e) => e.defect)).toEqual([null, 'ACME-1']);
  // Changed after the run that verified it.
  expect(
    criterionVerdict({ ...story, updatedAt: '2026-10-12T13:00:00Z' }, context({ cases: [kase('passed')] }))
      .verdict,
  ).toBe('Stale');
  // Wrong environment, skipped cases, or code alone: unverified, with the reason.
  const wrongEnv = criterionVerdict(
    story,
    context({ run: { ...run, env: 'dev', envOk: false }, cases: [kase('passed')] }),
  );
  expect(wrongEnv).toMatchObject({ verdict: 'Unverified', why: 'the latest run was in dev, not local' });
  expect(criterionVerdict(story, context({ cases: [kase('skipped')] })).verdict).toBe('Unverified');
  const codeOnly = criterionVerdict(story, context({ codeLinks: { 'ORD-1/AC-1': ['shop@1a2b'] } }));
  expect(codeOnly).toMatchObject({ verdict: 'Unverified', why: 'code is linked but no case verifies it' });
  expect(criterionVerdict(story, context({ cases: [kase('passed', '@ac:ORD-1/AC-2')] })).verdict).toBe(
    'Missing',
  );
});

test('a requirement rolls its criteria up', async () => {
  const { requirementVerdict, ledger } = await lib();
  expect(requirementVerdict(['Verified', 'Verified'])).toBe('Verified');
  expect(requirementVerdict(['Verified', 'Missing'])).toBe('Partially verified');
  expect(requirementVerdict(['Verified', 'Failing'])).toBe('Failing');
  expect(requirementVerdict(['Stale', 'Unverified'])).toBe('Stale');
  expect(requirementVerdict(['Unverified', 'Missing'])).toBe('Unverified');
  expect(requirementVerdict([])).toBe('Missing');
  const l = ledger(
    [{ key: '#1', title: 't', description: 'Requirement: ORD-1\n- AC-1: a\n- AC-2: b' }],
    context({ cases: [kase('passed')] }),
  );
  expect(l.byRequirement).toEqual({ 'Partially verified': 1 });
  expect(l.byCriterion).toEqual({ Verified: 1, Missing: 1 });
});
