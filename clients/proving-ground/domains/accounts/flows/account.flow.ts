import type { Credentials, Page } from '@framework';
import { AccountHeader } from '../ui/account-header';
import { LoginPage } from '../ui/login.page';

/** Signs in through the UI; registered as the login for a role in shared/fixtures. */
export async function signInToShop(page: Page, { username, password }: Credentials): Promise<void> {
  const login = new LoginPage(page);
  await login.open();
  await login.signIn(username, password);
  await page.waitForURL(/#\/search/);
}

/** The signed-in user's view; tests assert on what it exposes. */
export class AccountFlow {
  private constructor(private readonly header: AccountHeader) {}

  static async at(page: Page): Promise<AccountFlow> {
    return new AccountFlow(await new AccountHeader(page).open());
  }

  get basket() {
    return this.header.basket;
  }
}
