import { BasePage } from '@framework';

export class HomePage extends BasePage {
  protected readonly path = './';
  // Replace with an element unique to the client's home page.
  protected readonly readyIndicator = this.page.locator('body');
}
