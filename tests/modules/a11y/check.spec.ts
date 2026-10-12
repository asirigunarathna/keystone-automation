import { expect, test } from '@playwright/test';
import { accessibilityViolations } from '../../../src/modules/a11y';

// The lens reports; this check lets a test gate on accessibility (#486).
test('accessibility violations on the page are returned for a test to assert on', async ({ page }) => {
  await page.setContent(`<html lang="en"><head><title>Sign up</title></head><body><main>
    <p style="color:#bbb;background:#fff">Low-contrast help text</p>
    <ul role="tablist"><li>not a tab</li></ul>
  </main></body></html>`);
  const ids = (await accessibilityViolations(page)).map((v) => v.id);
  expect(ids).toEqual(expect.arrayContaining(['color-contrast', 'aria-required-children']));
  await page.setContent(
    '<html lang="en"><head><title>Fine</title></head><body><main><h1>Fine</h1></main></body></html>',
  );
  expect(await accessibilityViolations(page)).toEqual([]);
});
