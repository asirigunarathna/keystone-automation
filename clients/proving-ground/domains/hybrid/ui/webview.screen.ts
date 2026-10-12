import { inWebview, type NativeDriver } from '@framework';

/** The page inside ApiDemos' WebView screen (#567): web locators, reached through the webview context. */
export class WebviewScreen {
  constructor(private readonly app: NativeDriver) {}

  /** Title and visible text of the page the app shows in its webview. */
  read(): Promise<{ title: string; text: string }> {
    return inWebview(this.app, async () => ({
      title: String(await this.app.executeScript('return document.title', [])),
      text: await (await this.app.$('body')).getText(),
    }));
  }

  /** Types into the page's text box inside the webview and returns what the page now holds. */
  typeIntoTextbox(): Promise<string> {
    return inWebview(this.app, async () => {
      await (await this.app.$('#i_am_a_textbox')).setValue('typed inside the app');
      return String(
        await this.app.executeScript('return document.getElementById("i_am_a_textbox").value', []),
      );
    });
  }
}
