import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type TestInfo } from '@playwright/test';
import {
  FrameworkError,
  loadConfig,
  METRIC_CONTENT_TYPE,
  type FrameworkConfig,
  type Metric,
} from '../../../src/core';
import {
  API_EXCHANGES_ATTACHMENT,
  apiModule,
  apiModuleOptionsSchema,
  bearerToken,
  redactExchange,
  resolveApiConfig,
  test as apiTest,
  type ApiExchange,
} from '../../../src/modules/api';
import { recorder } from '../../../src/modules/api/fixtures';

const base: FrameworkConfig = { ...loadConfig(), client: 'self-test', env: 'dev', modules: {}, adapters: {} };
const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof FrameworkError ? e.code : 'UNEXPECTED';
  }
  return undefined;
};

let server: Server;
let origin = '';
apiTest.beforeAll(async () => {
  server = createServer((req, res) => {
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json', 'set-cookie': 'session=secret' });
      res.end(JSON.stringify(body));
    };
    if (req.url?.startsWith('/ok')) json(200, { id: 1, name: 'demo' });
    else json(500, { error: 'boom' });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
apiTest.afterAll(() => new Promise<void>((r) => server.close(() => r())));

const test = apiTest.extend({
  apiConfig: async ({}, use) =>
    use({
      settings: { baseUrl: origin, timeoutMs: 5_000, headers: {} },
      options: apiModuleOptionsSchema.parse({ requestBudgetMs: 2_000 }),
    }),
  apiAuth: async ({}, use) => use(bearerToken('top-secret')),
});

test.describe('api module 1.1 (reference pattern)', () => {
  test('declares its version and core range', () => {
    expect(apiModule).toMatchObject({ name: 'api', version: '1.1.0', coreApi: '^1.2.0', status: 'stable' });
  });

  test('resolves options with defaults and rejects unknown keys and missing settings', () => {
    const resolved = resolveApiConfig({
      ...base,
      api: { baseUrl: 'http://x.test', timeoutMs: 1, headers: {} },
    });
    expect(resolved.options).toMatchObject({ captureOnFailure: true, maxCapturedExchanges: 5 });
    expect(codeOf(() => resolveApiConfig({ ...base, api: undefined }))).toBe('API_NOT_CONFIGURED');
    expect(
      codeOf(() =>
        resolveApiConfig({
          ...base,
          api: { baseUrl: 'http://x.test', timeoutMs: 1, headers: {} },
          modules: { api: { enabled: true, retries: 3 } },
        }),
      ),
    ).toBe('API_INVALID_OPTIONS');
  });

  test('records a timing metric per request with its budget', async ({ api }, testInfo) => {
    const res = await api.get('/ok?x=1', { expectStatus: 200 });
    expect(res.body).toEqual({ id: 1, name: 'demo' });
    const metric = () =>
      testInfo.attachments
        .filter((a) => a.contentType === METRIC_CONTENT_TYPE)
        .map((a) => JSON.parse(String(a.body)) as Metric)
        .find((m) => m.name === 'api.request:GET /ok');
    await expect.poll(metric).toMatchObject({ unit: 'ms', budget: { max: 2_000 } });
    expect(metric()?.value).toBeGreaterThanOrEqual(0);
  });

  test('redacts secret headers and bounds large bodies in evidence', () => {
    const exchange: ApiExchange = {
      method: 'POST',
      url: '/ok',
      status: 200,
      durationMs: 3,
      requestHeaders: { Authorization: 'Bearer top-secret', accept: 'json' },
      requestBody: 'x'.repeat(5_000),
      responseHeaders: { 'set-cookie': 'session=secret' },
      responseBody: { ok: true },
    };
    const clean = redactExchange(exchange, ['authorization', 'set-cookie']);
    expect(clean.requestHeaders).toEqual({ Authorization: '[redacted]', accept: 'json' });
    expect(clean.responseHeaders['set-cookie']).toBe('[redacted]');
    expect(String(clean.requestBody)).toContain('(5000 chars)');
  });

  test('keeps the last exchanges and attaches them only when a test fails', async () => {
    const attached: { name: string; contentType?: string; body?: unknown }[] = [];
    const fake = (status: string) =>
      ({
        status,
        expectedStatus: 'passed',
        attach: async (name: string, o: object) => void attached.push({ name, ...o }),
      }) as unknown as TestInfo;
    const options = apiModuleOptionsSchema.parse({ maxCapturedExchanges: 2, requestBudgetMs: 10 });
    const ex = (i: number): ApiExchange => ({
      method: 'GET',
      url: `/item/${i}?q=1`,
      status: 500,
      durationMs: 20,
      requestHeaders: { authorization: 'Bearer s' },
      responseHeaders: {},
    });

    const failed = recorder(fake('failed'), options);
    [1, 2, 3].forEach((i) => failed.observe(ex(i)));
    await failed.finish();
    const evidence = attached.find((a) => a.name === API_EXCHANGES_ATTACHMENT);
    const kept = JSON.parse(String(evidence?.body)) as ApiExchange[];
    expect(kept.map((e) => e.url)).toEqual(['/item/2?q=1', '/item/3?q=1']);
    expect(kept[0]?.requestHeaders.authorization).toBe('[redacted]');
    const metric = JSON.parse(
      String(attached.find((a) => a.contentType === METRIC_CONTENT_TYPE)?.body),
    ) as Metric;
    expect(metric).toMatchObject({ name: 'api.request:GET /item/1', value: 20, budget: { max: 10 } });

    attached.length = 0;
    const passed = recorder(fake('passed'), options);
    passed.observe(ex(1));
    await passed.finish();
    expect(attached.some((a) => a.name === API_EXCHANGES_ATTACHMENT)).toBe(false);
  });
});
