#!/usr/bin/env node
/**
 * keystone — the tools a client framework uses from the Keystone library (ADR 0015).
 * Each runs against the current project (KEYSTONE_ROOT = working directory).
 *
 *   npx keystone <tool> [options]
 *   npx keystone licence      the client licence status (ADR 0016); never fails, never prints it
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

/** The client licence verdict in a locked build (ADR 0016); undefined when running from source. */
function licenceVerdict() {
  const infoFile = path.join(import.meta.dirname, '..', 'build-info.json');
  if (!existsSync(infoFile)) return undefined;
  const info = JSON.parse(readFileSync(infoFile, 'utf8'));
  if (!info.locked) return undefined;
  const root = process.env.KEYSTONE_ROOT ?? process.cwd();
  const file = path.join(root, 'keystone.licence');
  const text = process.env.KEYSTONE_LICENCE ?? (existsSync(file) ? readFileSync(file, 'utf8') : undefined);
  const { verifyLicence } = createRequire(import.meta.url)('../index.js');
  return verifyLicence(text, {
    publicKeys: info.publicKeys,
    version: info.version,
    today: new Date().toISOString().slice(0, 10),
  });
}

const TOOLS = {
  adopt: ['adopt.mjs', 'detect tools in place, port existing suites, install only what is missing'],
  assess: ['assess.mjs', 'ecosystem assessment: as-is, to-be, the route and a profile seed'],
  evidence: ['evidence.mjs', 'evidence center: baseline vs now, trends, forecasts, BI dataset'],
  manual: ['manual.mjs', 'manual test plan per sprint story and session records'],
  trace: ['trace.mjs', 'traceability from requirement to production, with broken links'],
  requirements: ['requirements.mjs', 'requirement ledger: a verdict per acceptance criterion from evidence'],
  gate: ['gate.mjs', 'release verdict: GO, CONDITIONAL or NO-GO'],
  trends: ['trends.mjs', 'pass and flaky rates, duration across runs'],
  flaky: ['flaky.mjs', 'cases flaky across recent runs'],
  failures: ['failures.mjs', 'record and list known fixes'],
  'known-failures': ['known-failures.mjs', 'review the known-failures registry'],
  'api-client': ['api-client.mjs', 'typed API client and L3 starters from an OpenAPI spec'],
  aidlc: ['aidlc.mjs', 'install or remove the keystone-qe plugin in AI-DLC (aidlc init | remove)'],
  'aidlc-sensor': ['aidlc.mjs', 'one keystone-qe sensor verdict for AI-DLC (JSON)'],
  'qe-check': ['aidlc.mjs', 'one QA/QE check verdict as JSON, for any lifecycle framework'],
  'api-collection': [
    'api-collection.mjs',
    'API layers L0–L2 from a spec as a Postman collection (Newman, Bruno)',
  ],
  design: ['design-check.mjs', 'test design: techniques and risks in high-risk domains'],
  deploy: ['deploy-record.mjs', 'record a deployment or recovery for the DORA keys'],
  env: ['env-config.mjs', 'environment drift check and vault → CI secret sync'],
  cleanup: ['ci-cleanup.mjs', 'remove old CI artifacts and caches (GitHub Actions)'],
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
  agents: ['agents-init.mjs', 'connect your coding agent: MCP, Playwright test agents, rules'],
};
const [tool, ...args] = process.argv.slice(2);
const verdict = licenceVerdict();
const who = verdict?.client ? ` for ${verdict.client}` : '';
if (tool === 'licence') {
  console.log(
    !verdict
      ? 'licence: not required (running from source)'
      : `licence${who}: ${verdict.state}${verdict.expires ? `, expires ${verdict.expires}` : ''}${verdict.reason ? ` (${verdict.reason})` : ''}`,
  );
  process.exit(0);
}
if (verdict?.state === 'refused') {
  console.error(
    `Keystone licence${who} refused: ${verdict.reason}. Contact your Keystone contact (ADR 0016).`,
  );
  process.exit(1);
}
if (verdict && verdict.state !== 'valid') console.warn(`⚠ Keystone licence${who}: ${verdict.reason}.`);
if (!tool || !TOOLS[tool]) {
  console.log('Usage: npx keystone <tool> [options]\n');
  for (const [name, [, what]] of Object.entries(TOOLS)) console.log(`  ${name.padEnd(15)} ${what}`);
  process.exit(tool ? 1 : 0);
}
const [file, , prefix = []] = TOOLS[tool];
const r = spawnSync(process.execPath, [path.join(import.meta.dirname, file), ...prefix, ...args], {
  stdio: 'inherit',
  env: { ...process.env, KEYSTONE_ROOT: process.env.KEYSTONE_ROOT ?? process.cwd() },
});
process.exit(r.status ?? 1);
