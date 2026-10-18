import { expect, test } from '@playwright/test';
import { toMarkdown } from '../../src/adapters/reporters/agent-summary';

// A summary never looks green when nothing ran (#638): it says NOT RUN, lists why each skip happened,
// and names the requirements this run did not test.
const base = {
  client: 'acme',
  env: 'dev',
  status: 'passed',
  durationMs: 1000,
  failures: [],
  omittedFailures: 0,
  layers: {},
  amber: [],
  knownFailures: [],
  lenses: {},
  perf: [],
  healed: 0,
};
const notRun = [
  { reason: 'Not run: environment "dev" is not configured', count: 3, examples: ['a', 'b', 'c'] },
];

test('a run that executed nothing is NOT RUN, with every skip reason and the untested requirements', () => {
  const md = toMarkdown({
    ...base,
    counts: { passed: 0, failed: 0, flaky: 0, skipped: 3 },
    notRun,
    requirements: [{ id: 'REQ-1', status: 'not tested', cases: 3 }],
  });
  expect(md.split('\n').slice(0, 7)).toEqual([
    '## NOT RUN — acme/dev (1s)',
    'passed 0 · failed 0 · flaky 0 · skipped 3',
    '',
    'Not run:',
    '- 3 × Not run: environment "dev" is not configured',
    '',
    'Requirements: 1 covered — failing: none · not tested in this run: REQ-1 (reports/traceability.md)',
  ]);
});

test('a run that executed tests keeps its status and lists no untested requirements', () => {
  const md = toMarkdown({
    ...base,
    counts: { passed: 3, failed: 0, flaky: 0, skipped: 0 },
    requirements: [{ id: 'REQ-1', status: 'passed', cases: 3 }],
  });
  expect(md.split('\n').slice(0, 4)).toEqual([
    '## PASSED — acme/dev (1s)',
    'passed 3 · failed 0 · flaky 0 · skipped 0',
    '',
    'Requirements: 1 covered — failing: none (reports/traceability.md)',
  ]);
});
