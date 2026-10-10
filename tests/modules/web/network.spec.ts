import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect } from '@playwright/test';
import { rehostHar, scrubHar, test } from '../../../src/modules/web';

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

test('recordings replay against the environment that runs them (#410)', ({}, testInfo) => {
  const file = testInfo.outputPath('search.har');
  const req = (url: string) => ({ request: { url, headers: [] }, response: { headers: [] } });
  fs.writeFileSync(
    file,
    JSON.stringify({
      log: {
        entries: [
          req('http://localhost:3000/rest/products/search?q=apple'),
          req('http://localhost:3000/assets/apple.jpg'),
          req('https://cdn.example.org/font.woff'),
        ],
      },
    }),
  );
  const moved = JSON.parse(fs.readFileSync(rehostHar(file, 'http://juiceshop:3000'), 'utf8'));
  expect(moved.log.entries.map((e: { request: { url: string } }) => e.request.url)).toEqual([
    'http://juiceshop:3000/rest/products/search?q=apple',
    'http://juiceshop:3000/assets/apple.jpg',
    'https://cdn.example.org/font.woff',
  ]);
  expect(rehostHar(file, 'http://localhost:3000')).toBe(file); // same origin: the recording itself
});

test.describe('fault injection (#115)', () => {
  // The real dependency: a local server that answers 200 and counts what reached it.
  let calls = 0;
  let server: http.Server;
  let origin = '';
  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url?.startsWith('/api/')) calls++;
      res.writeHead(200, { 'content-type': req.url === '/' ? 'text/html' : 'text/plain' });
      res.end(req.url === '/' ? '<h1>Shop</h1>' : 'ok');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  });
  test.afterAll(() => new Promise<void>((r) => server.close(() => r())));
  test.beforeEach(async ({ page }) => {
    calls = 0;
    await page.goto(origin);
  });

  test('slow adds latency and still reaches the dependency', async ({ page, network }) => {
    await network.faults.slow('**/api/stock', 300);
    const started = Date.now();
    expect(await fetchFrom(page, `${origin}api/stock`)).toEqual({ status: 200, body: 'ok' });
    expect(Date.now() - started).toBeGreaterThanOrEqual(290);
    expect(calls).toBe(1);
  });

  test('error fails a set number of times, then the dependency recovers', async ({ page, network }) => {
    await network.faults.error('**/api/pay', { status: 502, times: 2 });
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await fetchFrom(page, `${origin}api/pay`)).status);
    expect(statuses).toEqual([502, 502, 200]);
    expect(calls).toBe(1);
  });

  test('intermittent fails every nth request, deterministically', async ({ page, network }) => {
    await network.faults.intermittent('**/api/search', { every: 3, status: 500 });
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await fetchFrom(page, `${origin}api/search`)).status);
    expect(statuses).toEqual([200, 200, 500, 200, 200, 500]);
  });

  test('faults compose with mocks: unfaulted requests still get the mock', async ({ page, network }) => {
    await network.mock('**/api/stock', { json: { left: 3 } });
    await network.faults.error('**/api/stock', { times: 1 });
    expect((await fetchFrom(page, `${origin}api/stock`)).status).toBe(503);
    expect(await fetchFrom(page, `${origin}api/stock`)).toEqual({ status: 200, body: '{"left":3}' });
    expect(calls).toBe(0);
  });

  test('offline drops every request until back online, and faults are annotated', async ({
    page,
    network,
  }, info) => {
    await network.faults.offline();
    expect((await fetchFrom(page, `${origin}api/stock`)).status).toBe(0);
    await network.faults.offline(false);
    expect((await fetchFrom(page, `${origin}api/stock`)).status).toBe(200);
    expect(info.annotations.filter((a) => a.type === 'fault').map((a) => a.description)).toEqual([
      'offline',
      'back online',
    ]);
  });
});
