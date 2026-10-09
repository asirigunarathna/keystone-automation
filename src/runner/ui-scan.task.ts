import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { CLIENTS_DIR, loadConfig, PROJECT_ROOT } from '../core';
import {
  diffScans,
  readyElement,
  resolveWebConfig,
  scanScreen,
  screenDefinitionSchema,
  uiImpact,
} from '../modules/web';

/**
 * UI scan (#110), run by `npm run ui -- scan`: opens every defined screen, records or diffs its
 * baseline (clients/<client>/ui-baseline/<Screen>.json), maps changes to the code and tests that
 * depend on the screen, and fails only when a required element no longer matches.
 */
const config = loadConfig();
const clientDir = path.join(CLIENTS_DIR, config.client);
const update = process.env.KEYSTONE_UI_SCAN === 'update';
const outDir = path.join(PROJECT_ROOT, 'reports', 'ui-scan');

const screenFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? screenFiles(full) : e.name.endsWith('.screen.json') ? [full] : [];
  });

for (const file of screenFiles(clientDir)) {
  const screen = screenDefinitionSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
  test(`scan ${screen.name}`, async ({ page }) => {
    await page.goto(screen.path);
    await readyElement(page, screen).waitFor({ state: 'visible' });
    // Snapshots must not depend on timing: let late requests and transient notices settle first.
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1_500); // scan settle, not a test wait
    const scan = await scanScreen(page, screen, resolveWebConfig(config).options.testIdAttribute);
    const baselineFile = path.join(clientDir, 'ui-baseline', `${screen.name}.json`);
    fs.mkdirSync(outDir, { recursive: true });
    const source = path.relative(PROJECT_ROOT, file).split(path.sep).join('/');
    if (update || !fs.existsSync(baselineFile)) {
      fs.mkdirSync(path.dirname(baselineFile), { recursive: true });
      fs.writeFileSync(baselineFile, `${JSON.stringify(scan, null, 2)}\n`);
      fs.writeFileSync(
        path.join(outDir, `${screen.name}.json`),
        JSON.stringify({ screen: screen.name, source, recorded: true, changes: [] }),
      );
      return;
    }
    const changes = diffScans(JSON.parse(fs.readFileSync(baselineFile, 'utf8')), scan);
    const impact = changes.length ? uiImpact(clientDir, file, PROJECT_ROOT) : { code: [], tests: [] };
    fs.writeFileSync(
      path.join(outDir, `${screen.name}.json`),
      JSON.stringify({ screen: screen.name, source, changes, impact }),
    );
    expect(
      changes.filter((c) => c.level === 'red').map((c) => c.what),
      'elements the tests rely on no longer match',
    ).toEqual([]);
  });
}
