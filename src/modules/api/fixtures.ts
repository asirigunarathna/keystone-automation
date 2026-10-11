import { test as base, type TestInfo } from '@playwright/test';
import { attachMetric, loadConfig, useModule } from '@core';
import { ApiClient, type ApiExchange } from './api-client';
import { noAuth, type AuthStrategy } from './auth';
import { apiModule } from './module';
import { resolveApiConfig, type ApiModuleOptions, type ResolvedApiConfig } from './settings';

/** Metric name prefix for request timings: `api.request:<METHOD> <path>`. */
export const API_REQUEST_METRIC = 'api.request';
/** Attachment name for the request/response evidence of a failed test. */
export const API_EXCHANGES_ATTACHMENT = 'api-exchanges';

const MAX_BODY_CHARS = 4_000;
const REDACTED = '[redacted]';

const pathOf = (url: string): string => url.replace(/^[a-z]+:\/\/[^/]+/i, '').split('?')[0] || '/';

function bounded(body: unknown): unknown {
  if (body === undefined) return undefined;
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return text.length <= MAX_BODY_CHARS ? body : `${text.slice(0, MAX_BODY_CHARS)}… (${text.length} chars)`;
}

/** Evidence copy of an exchange: secret headers redacted, bodies bounded. */
export function redactExchange(exchange: ApiExchange, redactHeaders: readonly string[]): ApiExchange {
  const secret = new Set(redactHeaders.map((h) => h.toLowerCase()));
  const clean = (headers: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k, secret.has(k.toLowerCase()) ? REDACTED : v]),
    );
  return {
    ...exchange,
    requestHeaders: clean(exchange.requestHeaders),
    responseHeaders: clean(exchange.responseHeaders),
    requestBody: bounded(exchange.requestBody),
    responseBody: bounded(exchange.responseBody),
  };
}

/** Records timings as metrics and keeps the last exchanges for failure evidence. */
export function recorder(testInfo: TestInfo, options: ApiModuleOptions) {
  const recent: ApiExchange[] = [];
  const pending: Promise<void>[] = [];
  return {
    observe(exchange: ApiExchange) {
      recent.push(redactExchange(exchange, options.redactHeaders));
      if (recent.length > options.maxCapturedExchanges) recent.shift();
      pending.push(
        attachMetric(testInfo, {
          name: `${API_REQUEST_METRIC}:${exchange.method} ${pathOf(exchange.url)}`,
          value: exchange.durationMs,
          unit: 'ms',
          budget: options.requestBudgetMs === undefined ? undefined : { max: options.requestBudgetMs },
        }),
      );
    },
    async finish() {
      await Promise.all(pending);
      if (options.captureOnFailure && recent.length && testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach(API_EXCHANGES_ATTACHMENT, {
          body: JSON.stringify(recent, null, 2),
          contentType: 'application/json',
        });
      }
    },
  };
}

export interface ApiFixtures {
  /** Override per client/suite: `test.extend({ apiAuth: async ({}, use) => use(bearerToken(...)) })`. */
  apiAuth: AuthStrategy;
  /** API settings and `modules.api` options for the current client, validated. */
  apiConfig: ResolvedApiConfig;
  /** Typed client; records `api.request:*` metrics and attaches exchanges when the test fails. */
  api: ApiClient;
  /** Set by a further system's project (#472); otherwise the default api's address. */
  apiBaseUrl: string | undefined;
}

export const test = base.extend<ApiFixtures>({
  apiAuth: async ({}, use) => use(noAuth()),
  apiBaseUrl: [undefined, { option: true }],
  apiConfig: async ({}, use) => {
    const config = loadConfig();
    useModule(apiModule.name, config);
    await use(resolveApiConfig(config));
  },
  api: async ({ playwright, apiAuth, apiConfig, apiBaseUrl }, use, testInfo) => {
    const { settings, options } = apiConfig;
    const context = await playwright.request.newContext({
      baseURL: apiBaseUrl ?? settings.baseUrl,
      extraHTTPHeaders: settings.headers,
      timeout: settings.timeoutMs,
    });
    const record = recorder(testInfo, options);
    await use(new ApiClient(context, apiAuth, (exchange) => record.observe(exchange)));
    await record.finish();
    await context.dispose();
  },
});
