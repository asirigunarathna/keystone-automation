import { test as base, type Page } from '@playwright/test';
import { loadConfig, useModule } from '@core';
import type { BasePage } from './base-page';
import { webModule } from './module';

export type PageConstructor<T extends BasePage> = new (page: Page) => T;

export interface WebFixtures {
  /** Instantiates a page object, navigates to it and waits until it is ready. */
  openPage: <T extends BasePage>(Page: PageConstructor<T>) => Promise<T>;
}

export const test = base.extend<WebFixtures>({
  openPage: async ({ page }, use) => {
    useModule(webModule.name, loadConfig());
    await use((PageObject) => new PageObject(page).open());
  },
});
