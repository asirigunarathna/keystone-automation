import { BasePage } from '@framework';

/** UI object: the only place this screen's locators live (AUT-003). No assertions here. */
export class HomePage extends BasePage {
  protected readonly path = './';
  // Replace with an element unique to the client's home page (role, label or agreed test id).
  protected readonly readyIndicator = this.page.locator('body');
}
