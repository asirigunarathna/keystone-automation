import { test } from '@playwright/test';

/**
 * The functional phase (#585): every functional project depends on this marker, and the load test
 * is its teardown, so load runs alone after them — and still runs when one of them fails, which a
 * plain dependency would not. It records nothing in the client's results.
 */
test('functional phase', () => {});
