import { writeFile } from 'node:fs/promises';
import { test as base, type Page, type TestInfo } from '@playwright/test';
import { attachMetric, enabledLenses, FrameworkError, isMonitorRun, loadConfig, useModule } from '@core';
import type { BasePage } from './base-page';
import { webModule } from './module';
import { networkControl, type NetworkControl } from './network';
import { checkScreen, describeLocator, type ScreenDefinition } from './screens';
import { resolveWebConfig, type ResolvedWebConfig } from './settings';

export type PageConstructor<T extends BasePage> = new (page: Page) => T;

/** Name of the metric `openPage` records for every page it opens. */
export const PAGE_READY_METRIC = 'web.page-ready';

/** Attaches the current DOM by path, so the runner bridge carries it into the results model as a `dom` artifact. */
export async function captureDom(page: Page, testInfo: TestInfo): Promise<void> {
  if (page.isClosed()) return;
  const dom = await page.content().catch(() => undefined);
  if (dom === undefined) return;
  const path = testInfo.outputPath('dom.html');
  await writeFile(path, dom);
  await testInfo.attach('dom', { path, contentType: 'text/html' });
}

export interface WebFixtures {
  /** Web settings and `modules.web` options for the current client, validated. */
  webConfig: ResolvedWebConfig;
  /**
   * Instantiates a page object, navigates to it and waits until it is ready.
   * Records `web.page-ready` per page and attaches the DOM when the test fails.
   */
  openPage: <T extends BasePage>(Page: PageConstructor<T>) => Promise<T>;
  /** Mocks, failures and HAR record/replay for the journey's page (#112). */
  network: NetworkControl;
}

export const test = base.extend<WebFixtures>({
  webConfig: async ({}, use) => {
    const config = loadConfig();
    useModule(webModule.name, config);
    await use(resolveWebConfig(config));
  },
  network: async ({ page }, use) => {
    await use(networkControl(page));
  },
  openPage: async ({ page, webConfig }, use, testInfo) => {
    const { pageReadyBudgetMs, captureDomOnFailure } = webConfig.options;
    const config = loadConfig();
    const lenses = enabledLenses(config);
    const red: string[] = [];
    // Monitor runs (#286) are read-only: the page may read, never write.
    if (isMonitorRun())
      await page.route('**/*', (route) =>
        ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())
          ? route.fallback()
          : route.abort('blockedbyclient'),
      );
    await use(async (PageObject) => {
      const pageObject = new PageObject(page);
      const started = performance.now();
      await pageObject.open();
      await attachMetric(testInfo, {
        name: PAGE_READY_METRIC,
        value: Math.round(performance.now() - started),
        unit: 'ms',
        budget: pageReadyBudgetMs === undefined ? undefined : { max: pageReadyBudgetMs },
      });
      // Generated ui objects (#258) carry their definition: report healed locators with a fix (#111).
      const generated = PageObject as unknown as { screen?: ScreenDefinition; screenSource?: string };
      if (generated.screen) {
        for (const c of await checkScreen(page, generated.screen)) {
          if (c.status !== 'healed') continue;
          testInfo.annotations.push({
            type: 'amber',
            description: `healed ${generated.screen.name}.${c.key}: ${describeLocator(c.primary)} not found, matched ${describeLocator(c.healedBy!)} — fix proposed in reports/heal-proposals.json`,
          });
          testInfo.annotations.push({
            type: 'heal-proposal',
            description: JSON.stringify({
              source: generated.screenSource,
              screen: generated.screen.name,
              element: c.key,
              from: c.primary,
              to: c.healedBy,
            }),
          });
        }
      }
      // Lenses (#74): non-functional checks over the page the journey just opened.
      for (const { lens, settings } of lenses) {
        useModule(lens.module, config);
        const label = PageObject.name;
        const findings = await lens.inspect({ page, label, testInfo, options: settings.options });
        const reds = findings.filter((f) => f.level === 'red').length;
        testInfo.annotations.push({
          type: 'lens',
          description: JSON.stringify({
            lens: lens.name,
            page: label,
            red: reds,
            amber: findings.length - reds,
            enforced: settings.enforce,
          }),
        });
        for (const f of findings) {
          const message = `${lens.name} · ${label}: ${f.message}`;
          if (f.level === 'red' && settings.enforce) red.push(message);
          else testInfo.annotations.push({ type: 'amber', description: message });
        }
      }
      return pageObject;
    });
    if (captureDomOnFailure && testInfo.status !== testInfo.expectedStatus) await captureDom(page, testInfo);
    if (red.length) throw new FrameworkError(`Lens findings:\n${red.join('\n')}`, 'LENS_RED');
  },
});
