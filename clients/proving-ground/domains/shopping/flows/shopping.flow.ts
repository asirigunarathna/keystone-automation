import type { WebFixtures } from '@framework';
import { JuiceShopHome } from '../ui/home.page';

/** Shopping journeys; tests assert on the state it exposes. */
export class ShoppingFlow {
  private constructor(private readonly home: JuiceShopHome) {}

  static async open(openPage: WebFixtures['openPage']): Promise<ShoppingFlow> {
    const home = await openPage(JuiceShopHome);
    await home.dismissOverlays();
    return new ShoppingFlow(home);
  }

  searchFor(term: string): Promise<void> {
    return this.home.search(term);
  }

  product(name: string) {
    return this.home.product(name);
  }
}
