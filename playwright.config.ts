import { defineConfig, devices, type Project } from '@playwright/test';
import { loadConfig } from './src/core';

const config = loadConfig();
const clientTests = `clients/${config.client}/tests`;
const isCI = !!process.env.CI;

const BROWSER_DEVICES = {
  chromium: 'Desktop Chrome',
  firefox: 'Desktop Firefox',
  webkit: 'Desktop Safari',
} as const;
type Browser = keyof typeof BROWSER_DEVICES;

const browsers = (process.env.BROWSERS ?? 'chromium')
  .split(',')
  .map((b) => b.trim())
  .filter((b): b is Browser => b in BROWSER_DEVICES);

const projects: Project[] = [{ name: 'framework', testDir: 'tests/core', metadata: { module: 'core' } }];

const { web, api } = config;
if (web) {
  for (const browser of browsers) {
    projects.push({
      name: `web-${browser}`,
      testDir: `${clientTests}/web`,
      metadata: { module: 'web', layer: browser },
      use: {
        ...devices[BROWSER_DEVICES[browser]],
        baseURL: web.baseUrl,
        headless: web.headless,
        actionTimeout: web.defaultTimeoutMs,
      },
    });
  }
}
if (api) {
  projects.push({ name: 'api', testDir: `${clientTests}/api`, metadata: { module: 'api' } });
}

export default defineConfig({
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  outputDir: 'reports/artifacts',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'reports/html' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
    // Results model → adapters enabled in client config (json-results, CI, notifiers, agents).
    ['./src/runner/playwright-reporter.ts'],
  ],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  metadata: { client: config.client, env: config.env },
  projects,
});
