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

const projects: Project[] = [{ name: 'framework', testDir: 'tests/core' }];

const { web, api } = config;
if (web) {
  for (const browser of browsers) {
    projects.push({
      name: `web-${browser}`,
      testDir: `${clientTests}/web`,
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
  projects.push({ name: 'api', testDir: `${clientTests}/api` });
}

const lean = config.sustainability;
const capture = { off: 'off', 'on-failure': 'retain-on-failure', always: 'on' } as const;
const runQuarantined = process.env.RUN_QUARANTINE === 'true';

export default defineConfig({
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? lean.retries : 0,
  maxFailures: isCI ? lean.maxFailures : 0,
  workers: isCI ? 2 : undefined,
  grepInvert: lean.skipQuarantined && !runQuarantined ? /@quarantine/ : undefined,
  outputDir: 'reports/artifacts',
  reporter: [
    [isCI ? 'dot' : 'list'],
    ['html', { open: 'never', outputFolder: 'reports/html' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
    ['./src/adapters/reporters/agent-summary.ts'],
  ],
  use: {
    trace: capture[lean.artifacts],
    screenshot: lean.artifacts === 'off' ? 'off' : lean.artifacts === 'always' ? 'on' : 'only-on-failure',
    video: lean.video ? 'retain-on-failure' : 'off',
  },
  metadata: { client: config.client, env: config.env },
  projects,
});
