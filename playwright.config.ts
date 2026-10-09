import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Project } from '@playwright/test';
import { loadConfig, resolveRunPolicy } from './src/core';

const config = loadConfig();
// Client specs live under domains/<domain>/tests/{web,api} (or the older tests/{web,api}).
const clientDir = `clients/${config.client}`;
const isCI = !!process.env.CI;

const browsers = (process.env.BROWSERS ?? 'chromium').split(',');

// Client exports carry only the modules they selected, so module code is loaded only when present.
const hasModule = (name: string): boolean => fs.existsSync(path.join(__dirname, 'src/modules', name));

// tests/core plus module self-tests under tests/modules (absent from client exports).
// Framework self-tests are untagged and always run (only-changed still applies on PRs);
// the run policy's tag filter selects client cases only.
const projects: Project[] = [
  { name: 'framework', testDir: 'tests', grep: /.*/, metadata: { module: 'core' } },
];

if (hasModule('web')) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { webProjects } = require('./src/modules/web') as typeof import('./src/modules/web');
  projects.push(...webProjects(config, { testDir: clientDir, browsers }));
  // UI scan (#110): only when asked (npm run ui -- scan), never part of a suite.
  if (process.env.KEYSTONE_UI_SCAN) {
    const [scan] = webProjects(config, { testDir: 'src/runner', testMatch: 'ui-scan.task.ts' });
    if (scan) projects.push({ ...scan, name: 'ui-scan', metadata: { module: 'web' } });
  }
}
if (hasModule('mobile')) {
  // Typed locally: client exports without the mobile module must still typecheck this file.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { mobileProjects } = require('./src/modules/mobile') as {
    mobileProjects: (c: typeof config, o: { testDir: string }) => Project[];
  };
  if (
    (config.modules.mobile as { enabled?: boolean } | undefined)?.enabled !== false &&
    config.modules.mobile
  )
    projects.push(...mobileProjects(config, { testDir: clientDir }));
}
if (config.api) {
  projects.push({
    name: 'api',
    testDir: clientDir,
    testMatch: '**/tests/api/**/*.spec.ts',
    metadata: { module: 'api' },
  });
}

if (hasModule('perf') && config.api) {
  // Load cases run one at a time, so one load test never skews another's numbers (ADR 0012).
  projects.push({
    name: 'perf',
    testDir: clientDir,
    testMatch: '**/tests/perf/**/*.spec.ts',
    fullyParallel: false,
    metadata: { module: 'perf' },
  });
}

if (hasModule('security') && (config.web || config.api)) {
  // Security baselines run one at a time: each spiders the target for a bounded time.
  projects.push({
    name: 'security',
    testDir: clientDir,
    testMatch: '**/tests/security/**/*.spec.ts',
    fullyParallel: false,
    timeout: 10 * 60_000,
    metadata: { module: 'security' },
  });
}

const lean = config.sustainability;
const capture = { off: 'off', 'on-failure': 'retain-on-failure', always: 'on' } as const;
const runQuarantined = process.env.RUN_QUARANTINE === 'true';
// RUN_TRIGGER selects cases by the run policy (#80); without it, everything runs.
const run = process.env.RUN_TRIGGER ? resolveRunPolicy(config.runPolicy, process.env.RUN_TRIGGER) : undefined;

export default defineConfig({
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? lean.retries : 0,
  maxFailures: isCI ? lean.maxFailures : 0,
  workers: isCI ? 2 : undefined,
  grep: run?.grep,
  grepInvert: lean.skipQuarantined && !runQuarantined ? /@quarantine/ : undefined,
  outputDir: 'reports/artifacts',
  reporter: [
    [isCI ? 'dot' : 'list'],
    ['html', { open: 'never', outputFolder: 'reports/html' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
    // Results model → adapters enabled in client config (json-results, CI, notifiers, agents).
    ['./src/runner/playwright-reporter.ts'],
    ['./src/adapters/reporters/agent-summary.ts'],
  ],
  use: {
    trace: capture[lean.artifacts],
    screenshot: lean.artifacts === 'off' ? 'off' : lean.artifacts === 'always' ? 'on' : 'only-on-failure',
    video: lean.video ? 'retain-on-failure' : 'off',
  },
  metadata: { client: config.client, env: config.env, trigger: run?.trigger, target: run?.target },
  projects,
});
