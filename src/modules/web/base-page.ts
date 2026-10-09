import type { Locator, Page } from '@playwright/test';

/**
 * Base for page objects. Subclasses declare where the page lives and what proves it rendered;
 * assertions stay in tests, behaviour lives here.
 */
export abstract class BasePage {
  /** Path relative to the web baseUrl. */
  protected abstract readonly path: string;
  /**
   * Element whose visibility proves the page is ready for interaction. Declared as an accessor so
   * subclasses may implement it as a field (hand-written objects) or a getter (generated ones, #258).
   */
  protected abstract get readyIndicator(): Locator;

  constructor(readonly page: Page) {}

  async open(): Promise<this> {
    await this.page.goto(this.path);
    await this.waitUntilReady();
    return this;
  }

  async waitUntilReady(): Promise<void> {
    await this.readyIndicator.waitFor({ state: 'visible' });
  }
}
