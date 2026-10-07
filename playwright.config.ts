import { defineConfig, type Project } from '@playwright/test';
import { loadConfig } from './src/core';
import { webProjects } from './src/modules/web';

const config = loadConfig();
const clientTests = `clients/${config.client}/tests`;
const isCI = !!process.env.CI;

const browsers = (process.env.BROWSERS ?? 'chromium').split(',');

const projects: Project[] = [{ name: 'framework', testDir: 'tests/core', metadata: { module: 'core' } }];

projects.push(...webProjects(config, { testDir: `${clientTests}/web`, browsers }));
if (config.api) {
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
