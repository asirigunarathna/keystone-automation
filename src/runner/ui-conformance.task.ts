import fs from 'node:fs';
import path from 'node:path';
import { test, type Locator } from '@playwright/test';
import { PROJECT_ROOT } from '../core';

/**
 * Page-object conformance (#617), run by `npx keystone ui conformance`: in each desktop and phone
 * project, opens every page object of the project's domains and records whether it reached its
 * ready indicator and how many elements each of its locators matches. `scripts/ui.mjs` compares the
 * projects: a page ready on one viewport but not another, or a locator matching several elements,
 * is a finding — caught by a scan before any test fails on it.
 */
type Meta = { conformance: { project: string; domains: string[]; clientDir: string } };
type PageClass = new (page: import('@playwright/test').Page) => Record<string, unknown> & {
  waitUntilReady(): Promise<void>;
};

const isLocator = (v: unknown): v is Locator =>
  !!v &&
  typeof v === 'object' &&
  typeof (v as Locator).count === 'function' &&
  typeof (v as Locator).first === 'function';

const uiFiles = (clientDir: string, domains: string[]) =>
  domains.flatMap((d) => {
    const dir = path.join(clientDir, 'domains', d, 'ui');
    return fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((f) => /\.ts$/.test(f) && !f.endsWith('.d.ts'))
          .map((f) => path.join(dir, f))
      : [];
  });

test('page objects conform in this project', async ({ page }, info) => {
  test.setTimeout(10 * 60_000);
  const { project, domains, clientDir } = (info.project.metadata as Meta).conformance;
  const results: object[] = [];
  for (const file of uiFiles(clientDir, domains)) {
    // require, not import(): Playwright transpiles required TypeScript (and its @framework alias).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(file) as Record<string, unknown>;
    for (const [name, value] of Object.entries(mod)) {
      const Page = value as PageClass;
      if (typeof Page !== 'function' || typeof Page.prototype?.waitUntilReady !== 'function') continue;
      const po = new Page(page);
      const target = String((po as { path?: unknown }).path ?? '');
      const ready = await (async () => {
        try {
          await page.goto(target);
          await (po as unknown as { readyIndicator: Locator }).readyIndicator.waitFor({
            state: 'visible',
            timeout: 8_000,
          });
          return true;
        } catch {
          return false;
        }
      })();
      const locators: Record<string, number> = {};
      if (ready)
        for (const [prop, loc] of Object.entries(po))
          if (prop !== 'page' && isLocator(loc)) locators[prop] = await loc.count();
      results.push({
        file: path.relative(PROJECT_ROOT, file).split(path.sep).join('/'),
        pageObject: name,
        path: target,
        ready,
        locators,
      });
    }
  }
  const out = path.join(PROJECT_ROOT, 'reports', 'ui-conformance');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${project}.json`), `${JSON.stringify({ project, results }, null, 2)}\n`);
});
