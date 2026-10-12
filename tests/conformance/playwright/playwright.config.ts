import { defineConfig } from '@playwright/test';

// The conformance scenario (#495) run through the Playwright bridge's own conversion.
export default defineConfig({
  testDir: __dirname,
  testMatch: '*.conformance.ts',
  retries: 1,
  workers: 1,
  reporter: [[require.resolve('./capture-reporter')]],
  outputDir: process.env.CONFORMANCE_OUTPUT_DIR,
});
