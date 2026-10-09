import { BasePage } from '@framework';

/** Juice Shop login; locators by role and accessible name (AUT-002). */
export class LoginPage extends BasePage {
  protected readonly path = './#/login';
  private readonly closeWelcome = this.page.getByRole('button', { name: 'Close Welcome Banner' });
  private readonly acceptCookies = this.page.getByRole('button', { name: 'dismiss cookie message' });
  private readonly email = this.page.getByRole('textbox', { name: /email/i });
  private readonly password = this.page.getByRole('textbox', { name: /password/i });
  private readonly submit = this.page.getByRole('button', { name: 'Login', exact: true });
  protected readonly readyIndicator = this.closeWelcome;

  async signIn(username: string, password: string): Promise<void> {
    await this.closeWelcome.click();
    await this.acceptCookies.click();
    await this.email.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}
