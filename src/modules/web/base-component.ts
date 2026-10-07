import type { Locator, Page } from '@playwright/test';

/** Reusable UI fragment (header, table, modal...) scoped to a root locator. */
export abstract class BaseComponent {
  constructor(readonly root: Locator) {}

  get page(): Page {
    return this.root.page();
  }
}
