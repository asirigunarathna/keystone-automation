import fs from 'node:fs';
import { expect } from '@playwright/test';
import { scrubHar, test } from '../../../src/modules/web';

const ORIGIN = 'http://keystone.test/';
const fetchFrom = (page: import('@playwright/test').Page, url: string) =>
  page.evaluate(async (u) => {
    try {
      const res = await fetch(u);
      return { status: res.status, body: await res.text() };
    } catch {
      return { status: 0, body: 'network error' };
    }
  }, url);

test.describe('network control (#112)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(ORIGIN, (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Shop</h1>' }));
    await page.goto(ORIGIN);
  });

  test('mock answers matching requests with known data', async ({ page, network }) => {
    await network.mock('**/api/products', { json: [{ name: 'Keystone Test Tea' }], status: 200 });
    expect(await fetchFrom(page, `${ORIGIN}api/products`)).toEqual({
      status: 200,
      body: '[{"name":"Keystone Test Tea"}]',
    });
  });

  test('fail makes matching requests error like a lost connection', async ({ page, network }) => {
    await network.fail('**/api/orders');
    expect((await fetchFrom(page, `${ORIGIN}api/orders`)).status).toBe(0);
  });
});

test('recordings are scrubbed of cookies and auth headers before commit', ({}, testInfo) => {
  const file = testInfo.outputPath('rec.har');
  const entry = (headers: string[]) => ({
    request: { headers: headers.map((name) => ({ name, value: 'x' })), cookies: [{ name: 'sid' }] },
    response: {
      headers: [
        { name: 'Set-Cookie', value: 'sid=1' },
        { name: 'Content-Type', value: 'json' },
      ],
      cookies: [],
    },
  });
  fs.writeFileSync(
    file,
    JSON.stringify({ log: { entries: [entry(['Cookie', 'Authorization', 'Accept'])] } }),
  );
  scrubHar(file);
  const [e] = JSON.parse(fs.readFileSync(file, 'utf8')).log.entries;
  expect(e.request.headers.map((h: { name: string }) => h.name)).toEqual(['Accept']);
  expect(e.response.headers.map((h: { name: string }) => h.name)).toEqual(['Content-Type']);
  expect(e.request.cookies).toEqual([]);
});
