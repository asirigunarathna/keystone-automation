import { expect, test } from '@playwright/test';
import { classifyFailure, knownFix, type FailureKbEntry } from '../../src/core';

test('failures are labelled with their most likely cause (#277)', () => {
  const cases: [string, string | undefined, string][] = [
    ['apiRequestContext.get: connect ECONNREFUSED 127.0.0.1:9966', undefined, 'environment'],
    ['GET /orders returned 503 Service Unavailable', undefined, 'environment'],
    // #431: a body that breaks its declared content type is a contract break.
    [
      'FrameworkError: invalid_json_body: DELETE /pet/{petId} declares application/json but the body is not JSON',
      undefined,
      'product',
    ],
    // #410: a runner without a container runtime is the environment, not the product.
    [
      'FrameworkError: No "docker" CLI: the security baseline needs a container runtime',
      undefined,
      'environment',
    ],
    ['POST /owners expected 201, got 409: already exists', undefined, 'data'],
    ["strict mode violation: getByRole('button') resolved to 2 elements", undefined, 'test'],
    ["TypeError: Cannot read properties of undefined (reading 'id')", undefined, 'test'],
    ['API_L2_CONTRACT: schema_mismatch: /id must be integer', undefined, 'product'],
    ['expect(received).toBe(expected)\nExpected: "Confirmed"\nReceived: "Pending"', undefined, 'product'],
    ['FrameworkError: Lens findings: render · TodoPage: FCP 3140 over budget 1800', undefined, 'product'],
    ['anything at all', 'flaky', 'flaky'],
    ['segfault in the moon', undefined, 'unknown'],
  ];
  for (const [error, outcome, category] of cases)
    expect(classifyFailure({ error, outcome }).category, error).toBe(category);
});

test('a recorded fix is found again for the same failure with other values (#278)', () => {
  const kb: FailureKbEntry[] = [
    {
      error: 'connect ECONNREFUSED 127.0.0.1:9966 at GET /owners',
      fix: 'Start the systems under test (npm run sut:up)',
      addedBy: 'owner',
      addedAt: '2026-10-09',
    },
  ];
  const hit = knownFix(kb, 'connect ECONNREFUSED 10.0.0.7:8080 at GET /owners');
  expect(hit?.fix).toContain('sut:up');
  expect(hit!.confidence).toBeGreaterThanOrEqual(0.6);
  expect(knownFix(kb, 'expect(received).toBe(expected)')).toBeUndefined();
});
