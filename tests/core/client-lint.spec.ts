import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { ESLint, type Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { PROJECT_ROOT } from '../../src/core';

// The preset generated client repos import as @keystone/runtime/eslint (#406).
const preset = path.join(PROJECT_ROOT, 'templates/lint/client.mjs');
test.skip(!fs.existsSync(preset), 'lint preset not present');

type Preset = { keystoneClientRules: (o?: { base?: string }) => Linter.Config[] };

/** Rule ids and messages ESLint reports for one file at `rel` in a client repo layout. */
async function lint(rel: string, code: string): Promise<string[]> {
  const { keystoneClientRules } = (await import(pathToFileURL(preset).href)) as Preset;
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'client-lint-'));
  try {
    const eslint = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: [...(tseslint.configs.recommended as Linter.Config[]), ...keystoneClientRules()],
    });
    const [result] = await eslint.lintText(code, { filePath: path.join(cwd, rel) });
    return (result?.messages ?? []).map((m) => `${m.ruleId}: ${m.message}`);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

test.describe('client repo lint preset (#406)', () => {
  test('catches hollow, clock-waiting and focused tests', async () => {
    const found = await lint(
      'domains/checkout/tests/web/pay.spec.ts',
      "import { test } from '@framework';\ntest.only('pays', async ({ page }) => { await page.waitForTimeout(500); });\n",
    );
    expect(found.join('\n')).toContain('playwright/no-focused-test');
    expect(found.join('\n')).toContain('playwright/no-wait-for-timeout');
    expect(found.join('\n')).toContain('playwright/expect-expect');
  });

  test('keeps locators in ui objects and model SDKs out', async () => {
    expect(
      (
        await lint(
          'domains/checkout/tests/web/a.spec.ts',
          "import { test, expect } from '@framework';\ntest('a', { tag: ['@smoke'] }, async ({ page }) => { await expect(page.locator('#pay')).toBeVisible(); });\n",
        )
      ).join('\n'),
    ).toContain('AUT-003');
    expect(
      (
        await lint(
          'domains/checkout/ui/pay.ui.ts',
          "export const pay = (p: { locator: (s: string) => unknown }) => p.locator('//button');\n",
        )
      ).join('\n'),
    ).toContain('AUT-002');
    expect(
      (
        await lint(
          'domains/checkout/flows/pay.flow.ts',
          "import OpenAI from 'openai';\nexport const ai = OpenAI;\n",
        )
      ).join('\n'),
    ).toContain('AIG-001');
  });

  test('leaves scaffolds alone until they become tests', async () => {
    const found = await lint('domains/checkout/tests/web/pay.scaffold.ts', "test('pays', async () => {});\n");
    expect(found.every((m) => m.startsWith('null: File ignored'))).toBe(true);
  });

  test('knows the k6 runtime globals in perf scripts (#435)', async () => {
    const found = await lint(
      'perf/checkout.js',
      'export default function () { return [__ENV.BASE_URL, __VU, __ITER]; }\n',
    );
    expect(found.filter((m) => m.startsWith('no-undef'))).toEqual([]);
  });

  test('knows Node globals in the team’s tooling scripts (#600)', async () => {
    const found = await lint(
      'compose/seed.mjs',
      "const r = await fetch(process.env.URL ?? '');\nconsole.log(Buffer.from(await r.text()).length);\n",
    );
    expect(found.filter((m) => m.startsWith('no-undef'))).toEqual([]);
  });

  test('knows Cypress globals in Cypress suites and skips tool output (#72, #498)', async () => {
    const spec = await lint(
      'suites/cypress/legacy/cypress/e2e/home.cy.js',
      "describe('home', () => { it('loads', () => { cy.visit('/'); }); });\n",
    );
    expect(spec.filter((m) => m.startsWith('no-undef'))).toEqual([]);
    const config = await lint(
      'suites/cypress/legacy/cypress.config.js',
      "const { defineConfig } = require('cypress');\nmodule.exports = defineConfig({});\n",
    );
    expect(config.filter((m) => /no-undef|no-require-imports/.test(m))).toEqual([]);
    const report = await lint('perf/orders/target/gatling/run/js/stats.js', 'var stats = {};\n');
    expect(report.every((m) => m.startsWith('null: File ignored'))).toBe(true);
  });
});
