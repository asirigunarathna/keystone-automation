// Generated from home.screen.json by Keystone (npm run ui -- gen); do not edit — edit the definition and regenerate.
import { BasePage, readyElement, screenElement, type ScreenDefinition } from '@framework';

export const JUICE_SHOP_HOME_SCREEN: ScreenDefinition = {
  name: 'JuiceShopHome',
  path: './',
  ready: 'closeWelcome',
  elements: {
    closeWelcome: {
      role: 'button',
      name: 'Close Welcome Banner',
      optional: true,
    },
    acceptCookies: {
      role: 'button',
      name: 'dismiss cookie message',
      optional: true,
    },
    openSearch: {
      role: 'button',
      name: 'Open search',
      optional: true,
    },
  },
};

/** Locators for JuiceShopHome; business actions belong in the JuiceShopHome wrapper. */
export abstract class JuiceShopHomeBase extends BasePage {
  static readonly screen = JUICE_SHOP_HOME_SCREEN;
  static readonly screenSource = 'clients/proving-ground/domains/shopping/ui/home.screen.json';
  protected readonly path = './';
  /** role button "Close Welcome Banner", optional */
  get closeWelcome() {
    return screenElement(this.page, JUICE_SHOP_HOME_SCREEN, 'closeWelcome');
  }
  /** role button "dismiss cookie message", optional */
  get acceptCookies() {
    return screenElement(this.page, JUICE_SHOP_HOME_SCREEN, 'acceptCookies');
  }
  /** role button "Open search", optional */
  get openSearch() {
    return screenElement(this.page, JUICE_SHOP_HOME_SCREEN, 'openSearch');
  }
  protected get readyIndicator() {
    return readyElement(this.page, JUICE_SHOP_HOME_SCREEN);
  }
}
