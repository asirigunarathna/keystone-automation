import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { attachMetric } from '../../../src/core';
import { step } from '../../../src/runner/steps';

// The reference scenario of the engine contract (src/core/engine/conformance.ts), in Playwright.
test('conformance passes', { tag: ['@smoke', '@req:REQ-1', '@tc:TC-1'] }, async ({}, testInfo) => {
  await step('read the tags', 'the smoke tag is present', async () =>
    expect(testInfo.tags).toContain('@smoke'),
  );
  await attachMetric(testInfo, { name: 'conformance.duration', value: 5, unit: 'ms', budget: { max: 1000 } });
});

test('conformance fails', async ({}, testInfo) => {
  const evidence = testInfo.outputPath('screenshot.png');
  fs.writeFileSync(evidence, 'evidence');
  await testInfo.attach('screenshot', { path: evidence, contentType: 'image/png' });
  const total = [4, 5].reduce((a, b) => a + b, 0);
  await step('check the total', 'Total 10', async () => expect(`Total ${total}`).toBe('Total 10'));
});

// eslint-disable-next-line playwright/no-skipped-test -- the scenario needs a case the tool skips
test.skip('conformance skips', async ({}, testInfo) => {
  expect(testInfo.expectedStatus).toBe('skipped');
});

test('conformance retries', async ({}, testInfo) => {
  expect(testInfo.retry, 'passes on the retry').toBeGreaterThan(0);
});
