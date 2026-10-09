import type { TestInfo, TestType } from '@playwright/test';
import { assertValidTags } from '../core';

/**
 * Applies the tag taxonomy (ADR 0009) to every client test: a case with unknown, malformed or
 * missing suite tags fails before its body runs, naming each problem. Composed into "@framework".
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function guardTags<T extends TestType<any, any>>(test: T): T {
  return test.extend<{ tagGuard: void }>({
    tagGuard: [
      async ({}, use: (value: void) => Promise<void>, testInfo: TestInfo) => {
        assertValidTags(testInfo.tags, testInfo.titlePath.slice(1).join(' › '));
        await use();
      },
      { auto: true },
    ],
  }) as unknown as T;
}
