import type { TestInfo, TestType } from '@playwright/test';
import { loadConfig, loadKnownFailures, matchKnownFailure, type KnownFailure } from '../core';

// Loaded on first use, not at import: client configs import "@framework" themselves.
let registry: { env: string; entries: KnownFailure[] } | undefined;
const known = () => {
  if (!registry) {
    const { client, env } = loadConfig();
    registry = { env, entries: loadKnownFailures(client) };
  }
  return registry;
};

/**
 * Applies the client's known-failures registry (#256) to every client test: a registered case runs
 * as an expected failure with its bug linked, so a fixed defect turns red until the entry is removed.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function guardKnownFailures<T extends TestType<any, any>>(test: T): T {
  return test.extend<{ knownFailureGuard: void }>({
    knownFailureGuard: [
      async ({}, use: (value: void) => Promise<void>, testInfo: TestInfo) => {
        const { entries, env } = known();
        const entry = matchKnownFailure(entries, testInfo.titlePath.slice(1).join(' › '), env);
        if (entry) {
          testInfo.annotations.push({ type: 'known-failure', description: `${entry.bug}: ${entry.reason}` });
          testInfo.fail(true, `known failure ${entry.bug}`);
        }
        await use();
      },
      { auto: true },
    ],
  }) as unknown as T;
}
