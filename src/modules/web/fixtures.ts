import { writeFile } from 'node:fs/promises';
import { test as base, type Page, type TestInfo } from '@playwright/test';
import { attachMetric, loadConfig, useModule } from '@core';
import type { BasePage } from './base-page';
import { webModule } from './module';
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
}

export const test = base.extend<WebFixtures>({
  webConfig: async ({}, use) => {
    const config = loadConfig();
    useModule(webModule.name, config);
    await use(resolveWebConfig(config));
  },
  openPage: async ({ page, webConfig }, use, testInfo) => {
    const { pageReadyBudgetMs, captureDomOnFailure } = webConfig.options;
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
      return pageObject;
    });
    if (captureDomOnFailure && testInfo.status !== testInfo.expectedStatus) await captureDom(page, testInfo);
  },
});
