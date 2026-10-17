import { BasePage } from '@framework';

/** Header controls that only signed-in users see. */
export class AccountHeader extends BasePage {
  protected readonly path = './#/search';
  readonly basket = this.page.getByRole('button', { name: 'Show the shopping cart' });
  readonly accountMenu = this.page.getByRole('button', { name: 'Show/hide account menu' });
  // The basket shows only to signed-in users, on phones and desktops alike; the account menu moves
  // into the side navigation on narrow screens, so it cannot signal readiness there.
  protected readonly readyIndicator = this.basket;
}
