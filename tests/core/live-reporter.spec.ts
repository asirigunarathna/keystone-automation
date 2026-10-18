import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { failureOf, runFeedDir } from '../../src/runner/live-reporter';

test('the run feed is local only: off in CI, off on request, movable (#665)', () => {
  expect(runFeedDir({})).toBe(path.join(os.homedir(), '.keystone/logs/runs'));
  expect(runFeedDir({ CI: 'true' })).toBeNull();
  expect(runFeedDir({ KEYSTONE_RUN_FEED: '0' })).toBeNull();
  expect(runFeedDir({ KEYSTONE_RUN_FEED: '/tmp/feed' })).toBe('/tmp/feed');
});

test('a failure keeps its message with the expected and actual values when the assertion gives them (#665)', () => {
  const assertion = {
    error: {
      message:
        '\u001b[31mexpect(received).toBe(expected)\u001b[39m\n\nExpected: \u001b[32m"Paid"\u001b[39m\nReceived: \u001b[31m"Declined"\u001b[39m',
    },
  };
  expect(failureOf(assertion)).toEqual({
    message: 'expect(received).toBe(expected)',
    expected: '"Paid"',
    actual: '"Declined"',
  });
  const locator = {
    error: {
      message:
        'Error: expect(locator).toHaveText(expected)\n\nExpected string: "3 items left"\nReceived string: "2 items left"',
    },
  };
  expect(failureOf(locator)).toMatchObject({ expected: '"3 items left"', actual: '"2 items left"' });
  expect(failureOf({ error: { message: 'Timeout 5000ms exceeded.' } })).toEqual({
    message: 'Timeout 5000ms exceeded.',
    expected: null,
    actual: null,
  });
  expect(failureOf({ errors: [] })).toEqual({ message: '', expected: null, actual: null });
});
