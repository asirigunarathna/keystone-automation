import { expect, test } from '@playwright/test';
import { caseResultSchema, RESULTS_SCHEMA_VERSION } from '../../src/core';

test('results model 1.1 carries case ids, requirements and expected vs actual per step (#103)', () => {
  expect(RESULTS_SCHEMA_VERSION).toBe('1.1.0');
  const parsed = caseResultSchema.parse({
    id: 'c1',
    title: 'checkout › pays',
    tags: ['@smoke', '@req:ORD-12', '@tc:TC-310'],
    testCaseId: 'TC-310',
    requirements: ['ORD-12'],
    status: 'failed',
    durationMs: 10,
    steps: [
      {
        title: 'Then the order is confirmed',
        status: 'failed',
        durationMs: 5,
        expected: 'status Confirmed',
        actual: 'status Pending',
        steps: [],
      },
    ],
  });
  expect(parsed.steps[0]).toMatchObject({ expected: 'status Confirmed', actual: 'status Pending' });
  expect(
    caseResultSchema.parse({ id: 'c2', title: 't', status: 'passed', durationMs: 1 }).requirements,
  ).toEqual([]);
});
