import { BasePage } from '@framework';

/** Juice Shop login; locators by role and accessible name (AUT-002). */
export class LoginPage extends BasePage {
  protected readonly path = './#/login';
  private readonly closeWelcome = this.page.getByRole('button', { name: 'Close Welcome Banner' });
  private readonly acceptCookies = this.page.getByRole('button', { name: 'dismiss cookie message' });
  private readonly email = this.page.getByRole('textbox', { name: /email/i });
  private readonly password = this.page.getByRole('textbox', { name: /password/i });
  private readonly submit = this.page.getByRole('button', { name: 'Login', exact: true });
  // The form, not the welcome banner: the banner is transient and its timing differs per device (#617).
  protected readonly readyIndicator = this.email;

  async signIn(username: string, password: string): Promise<void> {
    // First-visit notices: dismissed when shown, never waited for.
    for (const notice of [this.closeWelcome, this.acceptCookies])
      await notice.click({ timeout: 3_000 }).catch(() => undefined);
    await this.email.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}
