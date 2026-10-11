import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT, TECHNIQUE_FAMILIES } from '../../src/core';

const tool = path.join(PROJECT_ROOT, 'scripts/design-check.mjs');
test.skip(!fs.existsSync(tool), 'design check not present');

type Case = { file: string; title: string; tags: string[] };
type Finding = { rule: string; where: string; finding: string };
type Design = {
  TECHNIQUE_FAMILIES: Record<string, string[]>;
  casesFromList: (list: object) => Case[];
  parseList: (stdout: string) => object;
  designFindings: (cases: Case[], profile: object) => Finding[];
};
const load = async () => (await import(pathToFileURL(tool).href)) as Design;

const c = (title: string, ...tags: string[]): Case => ({ file: 'x.spec.ts', title, tags });
const profile = {
  domains: [
    { name: 'checkout', risk: 'high' },
    { name: 'catalogue', risk: 'low' },
  ],
  plan: {
    risks: [
      { id: 'payment-failure', domain: 'checkout', likelihood: 3, impact: 5 },
      { id: 'slow-search', domain: 'catalogue', likelihood: 2, impact: 3 },
    ],
  },
};

test.describe('test design check (#383)', () => {
  test('the CLI mirrors the core technique families', async () => {
    expect((await load()).TECHNIQUE_FAMILIES).toEqual(TECHNIQUE_FAMILIES);
  });

  test('a high-risk domain that names and combines techniques and traces its risks passes', async () => {
    const { designFindings } = await load();
    const cases = [
      c('pays at the limit', 'domain:checkout', 'technique:boundary-value', 'risk:payment-failure'),
      c('double submit', 'domain:checkout', 'technique:error-guessing'),
      c('lists products', 'domain:catalogue'), // low risk: no technique needed
    ];
    expect(designFindings(cases, profile)).toEqual([]);
  });

  test('missing techniques, a single family and untraced risks are findings', async () => {
    const { designFindings } = await load();
    const cases = [
      c('pays', 'domain:checkout', 'technique:decision-table'),
      c('refunds', 'domain:checkout', 'risk:refund-loss'),
    ];
    expect(designFindings(cases, profile).map((f) => `${f.rule} ${f.finding}`)).toEqual([
      'DES-001 "refunds" names no @technique',
      'DES-010 no experience-based technique in a high-risk domain',
      "STR-007 @risk:refund-loss is not in the plan's risk register",
      'STR-007 risk scoring 15 has no case tagged @risk:payment-failure',
    ]);
  });

  test('cases come once from the Playwright list, whatever the number of projects', async () => {
    const { casesFromList } = await load();
    const spec = { file: 'a.spec.ts', title: 'pays', tags: ['smoke'] };
    const list = { suites: [{ specs: [spec], suites: [{ specs: [spec] }] }] };
    expect(casesFromList(list)).toEqual([spec]);
  });

  test('a delivery with no tests yet gets findings, not a listing failure (#419)', async () => {
    const { parseList, casesFromList, designFindings } = await load();
    const empty = parseList(JSON.stringify({ suites: [], errors: [{ message: 'Error: No tests found' }] }));
    expect(designFindings(casesFromList(empty), profile).map((f) => f.finding)).toContain(
      'high-risk domain has no cases',
    );
    expect(() => parseList(JSON.stringify({ suites: [], errors: [{ message: 'SyntaxError: x' }] }))).toThrow(
      'SyntaxError',
    );
    expect(() => parseList('Error: config failed')).toThrow('did not return a JSON test list');
  });
});

test('the design check lists the whole suite, whatever the run trigger (#445)', async () => {
  const { listEnv } = (await import(
    pathToFileURL(path.join(PROJECT_ROOT, 'scripts/design-check.mjs')).href
  )) as {
    listEnv: (e: Record<string, string>, c: string, t: string) => Record<string, string>;
  };
  const env = listEnv({ RUN_TRIGGER: 'pr', PATH: '/bin' }, 'acme', 'local');
  expect(env).toEqual({ PATH: '/bin', CLIENT: 'acme', TEST_ENV: 'local', RUN_QUARANTINE: 'true' });
});
