import { test } from '@playwright/test';

/** Annotation type carrying a step's expected result to the runner bridge. */
export const STEP_EXPECTED = 'step-expected';

/**
 * A test step with its expected result (#103): the result is recorded per step with expected vs
 * actual, so a failure reads "Then the order is confirmed — expected: status Confirmed — actual: …".
 *
 *   await step('Then the order is confirmed', 'status shows Confirmed', () => checkout.expectConfirmed());
 */
export async function step<T>(title: string, expected: string, body: () => Promise<T>): Promise<T> {
  test.info().annotations.push({ type: STEP_EXPECTED, description: JSON.stringify({ title, expected }) });
  return test.step(title, body);
}
