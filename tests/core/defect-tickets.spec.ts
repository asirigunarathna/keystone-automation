import { expect, test } from '@playwright/test';
import type { DefectDraft, Ticket, Tracker } from '../../src/core';
import { defectDraft, fileDefects } from '../../src/runner/defect-tickets';

// Filing defects into the client's tracker (#486): once per defect, evidence in the body, the
// latest verdict commented on tickets that already exist.
function fakeTracker(existing: string[] = []) {
  const filed: DefectDraft[] = [];
  const comments: [string, string][] = [];
  const tracker: Tracker = {
    tickets: async () => [],
    async fileDefect(draft) {
      const known = existing.includes(draft.fingerprint);
      filed.push(draft);
      const key = `#${filed.length}`;
      const ticket: Ticket = {
        key,
        type: 'bug',
        title: draft.title,
        status: 'open',
        open: true,
        url: `https://forge.test/issues/${filed.length}`,
        labels: [],
      };
      return { ...ticket, created: !known };
    },
    async comment(key, text) {
      comments.push([key, text]);
    },
  };
  return { tracker, filed, comments };
}

const trace = {
  run: 'run-7',
  env: 'local',
  runUrl: 'https://ci.test/runs/7',
  defects: [
    {
      id: 'ACME-1',
      verdict: 'reproduced',
      links: [
        {
          case: 'rejects zero quantity',
          status: 'failed',
          via: 'tag',
          evidence: ['test-results/zero/trace.zip'],
        },
      ],
    },
    {
      id: 'ACME-2',
      verdict: 're-verify: its cases now pass',
      links: [{ case: 'rejects a bad status', status: 'passed', via: 'known-failure', evidence: [] }],
    },
  ],
};

test('a defect becomes a ticket a developer can act on, with cases, verdict and evidence', () => {
  const draft = defectDraft(
    {
      id: 'ACME-1',
      title: 'Orders API accepts zero quantity',
      state: 'new',
      severity: 'high',
      foundIn: 'system-test',
    },
    trace.defects[0],
    trace,
  );
  expect(draft.title).toBe('ACME-1: Orders API accepts zero quantity');
  expect(draft.fingerprint).toBe('keystone-acme-1');
  expect(draft.body).toContain(
    '**Severity:** high · **Found in:** system-test · **Keystone defect:** ACME-1 (new)',
  );
  expect(draft.body).toContain('**Verdict:** reproduced (run run-7, local)');
  expect(draft.body).toContain('- rejects zero quantity — failed (tag)');
  expect(draft.body).toContain('`test-results/zero/trace.zip` (run artifacts)');
  expect(draft.body).toContain('Run: https://ci.test/runs/7');
});

test('open defects are filed once; existing tickets get the latest verdict; closed ones are left alone', async () => {
  const { tracker, filed, comments } = fakeTracker(['keystone-acme-2']);
  const result = await fileDefects(
    tracker,
    [
      { id: 'ACME-1', title: 'Zero quantity accepted', state: 'new' },
      { id: 'ACME-2', title: 'Status outside the contract', state: 'open' },
      { id: 'ACME-3', title: 'Old defect', state: 'closed' },
      { id: 'ACME-4', title: 'Not a defect', state: 'rejected' },
    ],
    trace,
  );
  expect(filed.map((d) => d.fingerprint)).toEqual(['keystone-acme-1', 'keystone-acme-2']);
  expect(result).toEqual([
    { id: 'ACME-1', key: '#1', url: 'https://forge.test/issues/1', created: true },
    { id: 'ACME-2', key: '#2', url: 'https://forge.test/issues/2', created: false },
  ]);
  expect(comments).toEqual([
    ['#2', 'Keystone re-checked ACME-2 on run run-7: re-verify: its cases now pass.'],
  ]);
});
