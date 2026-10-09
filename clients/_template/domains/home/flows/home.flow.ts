import type { WebFixtures } from '@framework';
import { HomePage } from '../ui/home.page';

/** Flow: business actions for this domain, built from ui objects. Tests call flows, never ui objects. */
export class HomeFlow {
  private constructor(private readonly home: HomePage) {}

  static async open(openPage: WebFixtures['openPage']): Promise<HomeFlow> {
    return new HomeFlow(await openPage(HomePage));
  }

  /** Observable state for the test to assert on. */
  get page() {
    return this.home.page;
  }
}
