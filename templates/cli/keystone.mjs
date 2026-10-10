#!/usr/bin/env node
/**
 * keystone — the tools a client framework uses from the Keystone library (ADR 0015).
 * Each runs against the current project (KEYSTONE_ROOT = working directory).
 *
 *   npx keystone <tool> [options]
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const TOOLS = {
  gate: ['gate.mjs', 'release verdict: GO, CONDITIONAL or NO-GO'],
  trends: ['trends.mjs', 'pass and flaky rates, duration across runs'],
  flaky: ['flaky.mjs', 'cases flaky across recent runs'],
  failures: ['failures.mjs', 'record and list known fixes'],
  'known-failures': ['known-failures.mjs', 'review the known-failures registry'],
  'api-client': ['api-client.mjs', 'typed API client and L3 starters from an OpenAPI spec'],
  design: ['design-check.mjs', 'test design: techniques and risks in high-risk domains'],
  deploy: ['deploy-record.mjs', 'record a deployment or recovery for the DORA keys'],
  kpis: ['kpis.mjs', 'KPIs from runs, history, defect records and the plan'],
  defects: ['defects.mjs', 'check defect records: lifecycle, severity, priority, root cause'],
  import: ['import-results.mjs', 'import JUnit, k6 or ZAP results into the summary'],
  matrix: ['platform.mjs', 'test pack completion by domain and level', ['matrix']],
  ui: ['ui.mjs', 'screen definitions: gen, scan, heal'],
  record: ['record.mjs', 'convert a codegen recording into domain code'],
  locators: ['locator-report.mjs', 'locator strategy report'],
  pii: ['pii-check.mjs', 'scan for real personal data'],
  sut: ['sut.mjs', 'start, check or stop the systems under test'],
  mcp: ['mcp-server.mjs', 'MCP server for supervised agents'],
};
const [tool, ...args] = process.argv.slice(2);
if (!tool || !TOOLS[tool]) {
  console.log('Usage: npx keystone <tool> [options]\n');
  for (const [name, [, what]] of Object.entries(TOOLS)) console.log(`  ${name.padEnd(15)} ${what}`);
  process.exit(tool ? 1 : 0);
}
const [file, , prefix = []] = TOOLS[tool];
const r = spawnSync('node', [path.join(import.meta.dirname, file), ...prefix, ...args], {
  stdio: 'inherit',
  env: { ...process.env, KEYSTONE_ROOT: process.env.KEYSTONE_ROOT ?? process.cwd() },
});
process.exit(r.status ?? 1);
