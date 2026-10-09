import { devices, type Project } from '@playwright/test';
import type { FrameworkConfig } from '@core';
import { webModule } from './module';
import { resolveWebConfig } from './settings';

export const WEB_BROWSERS = {
  chromium: 'Desktop Chrome',
  firefox: 'Desktop Firefox',
  webkit: 'Desktop Safari',
} as const;
export type WebBrowser = keyof typeof WEB_BROWSERS;

export interface WebProjectsOptions {
  /** Client folder (or test folder) holding the web specs, e.g. `clients/demo`. */
  testDir: string;
  /** Which files are web specs; defaults to every spec under a `tests/web` folder. */
  testMatch?: string | string[];
  /** Defaults to chromium only. Unknown names are ignored. */
  browsers?: readonly string[];
}

const isBrowser = (b: string): b is WebBrowser => b in WEB_BROWSERS;

/**
 * The Playwright projects this module contributes: one per browser, tagged with module and layer
 * metadata so the runner bridge files every case under `web` in the results model.
 * Returns none when the client has no web settings.
 */
export function webProjects(
  config: FrameworkConfig,
  { testDir, testMatch = '**/tests/web/**/*.spec.ts', browsers = ['chromium'] }: WebProjectsOptions,
): Project[] {
  const { web } = config;
  if (!web) return [];
  const { testIdAttribute } = resolveWebConfig(config).options;
  return browsers
    .map((b) => b.trim())
    .filter(isBrowser)
    .map((browser) => ({
      name: `${webModule.name}-${browser}`,
      testDir,
      testMatch,
      metadata: { module: webModule.name, layer: browser },
      use: {
        ...devices[WEB_BROWSERS[browser]],
        baseURL: web.baseUrl,
        headless: web.headless,
        actionTimeout: web.defaultTimeoutMs,
        testIdAttribute,
      },
    }));
}
