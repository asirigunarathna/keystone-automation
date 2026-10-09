import { BasePage } from '@framework';

/** Header controls that only signed-in users see. */
export class AccountHeader extends BasePage {
  protected readonly path = './#/search';
  readonly basket = this.page.getByRole('button', { name: 'Show the shopping cart' });
  readonly accountMenu = this.page.getByRole('button', { name: 'Show/hide account menu' });
  protected readonly readyIndicator = this.accountMenu;
}
