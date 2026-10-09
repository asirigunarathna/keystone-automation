import { BasePage } from '@framework';

/** Juice Shop home with search; locators by role and accessible name (AUT-002). */
export class JuiceShopHome extends BasePage {
  protected readonly path = './';
  private readonly closeWelcome = this.page.getByRole('button', { name: 'Close Welcome Banner' });
  private readonly acceptCookies = this.page.getByRole('button', { name: 'dismiss cookie message' });
  private readonly openSearch = this.page.getByRole('button', { name: 'Open search' });
  private readonly searchBox = this.page.locator('#searchQuery').getByRole('textbox');
  protected readonly readyIndicator = this.closeWelcome;

  /** Fresh sessions always show the welcome banner and cookie notice. */
  async dismissOverlays(): Promise<void> {
    await this.closeWelcome.click();
    await this.acceptCookies.click();
  }

  async search(term: string): Promise<void> {
    await this.openSearch.click();
    await this.searchBox.fill(term);
    await this.searchBox.press('Enter');
  }

  /** A product card, found by its image's accessible name. */
  product(name: string) {
    return this.page.getByRole('img', { name, exact: true });
  }
}
