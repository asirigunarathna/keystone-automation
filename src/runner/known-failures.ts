import type { TestInfo, TestType } from '@playwright/test';
import {
  environmentNotConfigured,
  FrameworkError,
  loadConfig,
  loadKnownFailures,
  matchKnownFailure,
  type KnownFailure,
} from '../core';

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
  return test.extend<{ knownFailureGuard: void; environmentGuard: void }>({
    // An environment still on placeholder addresses (#638) is not tested: its tests are reported not
    // run with the reason, never failed as unreachable. KEYSTONE_REQUIRE_ENV=1 makes it an error (CI).
    environmentGuard: [
      async ({}, use: (value: void) => Promise<void>, testInfo: TestInfo) => {
        const reason = environmentNotConfigured(
          { name: testInfo.project.name, use: testInfo.project.use as Record<string, unknown> },
          loadConfig(),
        );
        if (reason && process.env.KEYSTONE_REQUIRE_ENV === '1')
          throw new FrameworkError(reason, 'CONFIG_ENV_NOT_CONFIGURED');
        if (reason) testInfo.annotations.push({ type: 'not-run', description: reason });
        testInfo.skip(!!reason, reason ?? '');
        await use();
      },
      { auto: true },
    ],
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
