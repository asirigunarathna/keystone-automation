import { JuiceShopHomeBase } from './home.generated';

/** Juice Shop home with search; locators live in home.screen.json, by role and accessible name (AUT-002). */
export class JuiceShopHome extends JuiceShopHomeBase {
  /** Scoped to the search component: not expressible as one screen element, so kept here. */
  private readonly searchBox = this.page.locator('#searchQuery').getByRole('textbox');

  /** Fresh sessions always show the welcome banner and cookie notice. */
  async dismissOverlays(): Promise<void> {
    await this.closeWelcome.click();
    await this.acceptCookies.click();
  }

  /** Opens the search box when it is closed; a second search reuses the open box. */
  async search(term: string): Promise<void> {
    // Wait on state, never on a snapshot (AUT-004): under a loaded gate run the box can still be
    // opening when a one-off isVisible() looks, and the search was then never submitted.
    if (!(await this.searchBox.isVisible())) await this.openSearch.click();
    await this.searchBox.waitFor({ state: 'visible' });
    await this.searchBox.fill(term);
    await this.searchBox.press('Enter');
    await this.page.waitForURL((url) => url.hash.includes(`q=${encodeURIComponent(term)}`));
  }

  /** A product card, found by its image's accessible name. */
  product(name: string) {
    return this.page.getByRole('img', { name, exact: true });
  }
}
