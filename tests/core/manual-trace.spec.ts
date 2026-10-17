import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Manual test intelligence (#553) and end-to-end traceability (#554): rules decide what a person
// tests and what to automate; a manual session is executed evidence; every broken link is named.
const load = async <T>(file: string): Promise<T> =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib', file)).href)) as T;
type Manual = {
  automationVerdict: (c: { text: string }, o?: object) => { verdict: string; reason: string };
  manualPlan: (
    s: object,
    o: object,
  ) => { type: string; criteria: string[]; timeboxMinutes: number; charter: string }[];
};
type Verdicts = {
  criterionVerdict: (s: object, c: object) => { verdict: string; evidence: { run: string }[] };
};
type Trace = {
  productionIssues: (t: object[], d: object[]) => { key: string; requirement: string | null }[];
  chains: (l: object, c: object) => { gaps: string[]; delivery: object[]; testing: { manual: number } }[];
};

test('the oracle decides the automation verdict', async () => {
  const { automationVerdict } = await load<Manual>('manual.mjs');
  expect(automationVerdict({ text: 'The total is the sum of the lines' }).verdict).toBe('automate fully');
  expect(automationVerdict({ text: 'The error message is clear' }).verdict).toBe('manual');
  expect(automationVerdict({ text: 'Every field has a label' }).verdict).toBe('automate partly');
  expect(automationVerdict({ text: 'The total is correct' }, { volatile: true }).verdict).toBe(
    'manual for now',
  );
  expect(automationVerdict({ text: 'Pay by NFC' }, { exposure: 12 }).verdict).toBe('automate partly');
  expect(automationVerdict({ text: 'Anything' }, { automated: true }).verdict).toBe('automated');
});

test('a story gets exploratory, usability and accessibility charters timeboxed by risk', async () => {
  const { manualPlan } = await load<Manual>('manual.mjs');
  const story = {
    title: 'Checkout',
    criteria: [
      { id: 'AC-1', text: 'The total is the sum of the lines' },
      { id: 'AC-2', text: 'The flow is easy to follow' },
      { id: 'AC-3', text: 'Every field has a label' },
    ],
  };
  const plan = manualPlan(story, { risk: { risk: 'Wrong totals.', exposure: 12 }, owner: 'qa' });
  expect(plan.map((c) => c.type)).toEqual(['exploratory', 'usability', 'accessibility judgement']);
  expect(plan[1]!.criteria).toEqual(['AC-2']);
  expect(plan.every((c) => c.timeboxMinutes === 90)).toBe(true);
  // An API-only story gets no screen-based accessibility charter.
  expect(manualPlan(story, { owner: 'qa', kinds: new Set(['api']) }).map((c) => c.type)).not.toContain(
    'accessibility judgement',
  );
});

test('a manual session in the required environment verifies a criterion', async () => {
  const { criterionVerdict } = await load<Verdicts>('requirement-verdicts.mjs');
  const run = { id: 'r1', at: '2026-10-12T12:00:00Z', env: 'local', requiredEnv: 'stage', envOk: false };
  const story = { requirement: 'ORD-1', key: 'ACME-1', criterion: { id: 'AC-2' }, updatedAt: '2026-10-01' };
  const session = { story: 'ACME-1', criteria: ['AC-2'], charter: 'c', at: '2026-10-13T00:00:00Z' };
  const ctx = { run, cases: [], codeLinks: {}, defectOf: () => null };
  expect(
    criterionVerdict(story, { ...ctx, sessions: [{ ...session, env: 'stage', result: 'pass' }] }),
  ).toMatchObject({
    verdict: 'Verified',
    evidence: [{ run: 'manual' }],
  });
  expect(
    criterionVerdict(story, { ...ctx, sessions: [{ ...session, env: 'stage', result: 'issues' }] }).verdict,
  ).toBe('Failing');
  expect(
    criterionVerdict(story, { ...ctx, sessions: [{ ...session, env: 'local', result: 'pass' }] }).verdict,
  ).toBe('Missing');
});

test('the chain names every broken link from story to production', async () => {
  const { chains, productionIssues } = await load<Trace>('trace-chain.mjs');
  const issues = productionIssues(
    [
      {
        key: 'ACME-9',
        type: 'bug',
        labels: ['production'],
        title: 't',
        open: true,
        description: 'Requirement: ORD-1\nAC-1 broke',
      },
    ],
    [],
  );
  expect(issues).toMatchObject([{ key: 'ACME-9', requirement: 'ORD-1' }]);
  const ledger = {
    requirements: [
      {
        requirement: 'ORD-1',
        key: 'ACME-1',
        title: 'Orders',
        verdict: 'Unverified',
        criteria: [{ id: 'AC-1', evidence: [] }],
      },
    ],
  };
  const commits = [{ repo: 'shop', sha: 'a1', at: '2026-10-10', subject: 'feat: orders (ORD-1)' }];
  const deployments = [{ at: '2026-10-11', env: 'stage', commit: 'a1', status: 'succeeded' }];
  const [chain] = chains(ledger, { commits, deployments, issues, contains: () => true });
  expect(chain!.delivery).toHaveLength(1);
  expect(chain!.gaps).toEqual([
    'testing: unverified',
    'delivered without being verified',
    'production issue ACME-9: no case covers AC-1',
  ]);
});

test('a story takes its risk exposure from the plan’s likelihood and impact', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-manual-'));
  try {
    const write = (file: string, data: unknown) => {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), JSON.stringify(data));
    };
    fs.writeFileSync(path.join(root, 'client.config.ts'), '');
    write('profile.json', {
      plan: {
        risks: [
          {
            id: 'repo-loss',
            domain: 'repos',
            risk: 'r',
            likelihood: 3,
            impact: 5,
            owner: 'o',
            mitigation: 'm',
          },
        ],
      },
    });
    write('reports/requirement-tickets.json', {
      tickets: [
        {
          key: '#1',
          type: 'story',
          title: 'Create a repository',
          description: 'Requirement: REPO-1\nAC-1: The repository is stored',
          labels: [],
        },
      ],
    });
    write('reports/keystone-results.json', {
      suites: [
        {
          module: 'api',
          cases: [{ title: 'creates', status: 'passed', tags: ['@ac:REPO-1/AC-1', '@risk:repo-loss'] }],
        },
      ],
    });
    const res = spawnSync(process.execPath, [path.join(PROJECT_ROOT, 'scripts/manual.mjs'), 'plan'], {
      encoding: 'utf8',
      env: { ...process.env, KEYSTONE_ROOT: root },
    });
    expect(res.status, res.stderr).toBe(0);
    expect(fs.readFileSync(path.join(root, 'reports/manual-plan.md'), 'utf8')).toContain(
      'risk repo-loss, exposure 15',
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
