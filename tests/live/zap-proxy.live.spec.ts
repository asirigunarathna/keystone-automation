import { expect, test } from '@playwright/test';

/**
 * Live (#639): browses the Astronomy Shop so the run's traffic passes through ZAP. Run with
 * KEYSTONE_LIVE=1 KEYSTONE_ZAP_PROXY=1 against ASTRONOMY_URL (default http://localhost:8090); ZAP's
 * passive findings for these pages land in reports/zap-proxy.json after the run.
 */
const base = (process.env.ASTRONOMY_URL ?? 'http://localhost:8090').replace(/\/$/, '');

test('a shopper browses home, a product and the cart through the proxy', async ({ page }) => {
  await page.goto(`${base}/`);
  await expect(page.getByRole('heading', { name: /telescopes/i })).toBeVisible();
  await page.goto(`${base}/product/OLJCESPC7Z`);
  await expect(page.getByRole('button', { name: /add to cart/i })).toBeVisible();
  await page.goto(`${base}/cart`);
  await expect(page).toHaveURL(/\/cart/);
});
