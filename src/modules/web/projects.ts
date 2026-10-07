import { devices, type Project } from '@playwright/test';
import type { FrameworkConfig } from '@core';
import { webModule } from './module';

export const WEB_BROWSERS = {
  chromium: 'Desktop Chrome',
  firefox: 'Desktop Firefox',
  webkit: 'Desktop Safari',
} as const;
export type WebBrowser = keyof typeof WEB_BROWSERS;

export interface WebProjectsOptions {
  /** Client test folder holding the web specs, e.g. `clients/demo/tests/web`. */
  testDir: string;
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
  { testDir, browsers = ['chromium'] }: WebProjectsOptions,
): Project[] {
  const { web } = config;
  if (!web) return [];
  return browsers
    .map((b) => b.trim())
    .filter(isBrowser)
    .map((browser) => ({
      name: `${webModule.name}-${browser}`,
      testDir,
      metadata: { module: webModule.name, layer: browser },
      use: {
        ...devices[WEB_BROWSERS[browser]],
        baseURL: web.baseUrl,
        headless: web.headless,
        actionTimeout: web.defaultTimeoutMs,
      },
    }));
}
