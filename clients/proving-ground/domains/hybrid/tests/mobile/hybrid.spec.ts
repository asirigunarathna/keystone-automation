import { expect, test } from '@framework';
import { HybridDemo } from '../../flows/hybrid.flow';

// Hybrid apps (#567): ApiDemos' WebView screen on the local emulator, driven through its webview.
test(
  'a hybrid screen shows its web page and accepts input inside the app',
  { tag: ['@smoke', '@domain:hybrid', '@technique:use-case'] },
  async ({ nativeApp }) => {
    const demo = new HybridDemo(nativeApp);
    const page = await demo.content();
    expect(page.title).toBe('I am a page title');
    expect(page.text).toContain('This page is a Selenium sandbox');
    expect(await demo.typeInPage()).toBe('typed inside the app');
  },
);
