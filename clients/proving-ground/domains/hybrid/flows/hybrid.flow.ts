import type { NativeDriver } from '@framework';
import { WebviewScreen } from '../ui/webview.screen';

/** A hybrid app: native shell, web content; the flow states what a user sees and does in it. */
export class HybridDemo {
  private readonly page: WebviewScreen;

  constructor(app: NativeDriver) {
    this.page = new WebviewScreen(app);
  }

  async content() {
    return this.page.read();
  }

  async typeInPage() {
    return this.page.typeIntoTextbox();
  }
}
