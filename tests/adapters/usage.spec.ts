import { expect, test } from '@playwright/test';
import { usageLine } from '../../src/adapters/reporters/agent-summary';

test('usage is reported against budgets with warning and fallback thresholds (#226)', ({}, t) => {
  const dir = t.outputPath('r');
  expect(usageLine(dir, 'demo', 60_000, 10, { runMinutes: 10, apiCallsPerRun: 100 })).toBe(
    'Usage: run 1 min of 10 min (10%) · API calls 10 of 100 (10%)',
  );
  expect(usageLine(dir, 'demo', 60_000, 85, { apiCallsPerRun: 100 })).toContain(
    '— warning: over 80% of a budget',
  );
  expect(usageLine(dir, 'demo', 12 * 60_000, 0, { runMinutes: 10 })).toContain('— over budget: run locally');
  expect(usageLine(dir, 'demo', 60_000, 3, {})).toBe('Usage: run 1 min · API calls 3');
});
