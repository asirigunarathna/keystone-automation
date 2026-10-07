import { test as base } from '@playwright/test';
import { FrameworkError, loadConfig, useModule } from '@core';
import { ApiClient } from './api-client';
import { noAuth, type AuthStrategy } from './auth';
import { apiModule } from './module';

export interface ApiFixtures {
  /** Override per client/suite: `test.extend({ apiAuth: async ({}, use) => use(bearerToken(...)) })`. */
  apiAuth: AuthStrategy;
  api: ApiClient;
}

export const test = base.extend<ApiFixtures>({
  apiAuth: async ({}, use) => use(noAuth()),
  api: async ({ playwright, apiAuth }, use) => {
    const config = loadConfig();
    useModule(apiModule.name, config);
    if (!config.api) {
      throw new FrameworkError(`Client "${config.client}" has no api settings`, 'API_NOT_CONFIGURED');
    }
    const context = await playwright.request.newContext({
      baseURL: config.api.baseUrl,
      extraHTTPHeaders: config.api.headers,
      timeout: config.api.timeoutMs,
    });
    await use(new ApiClient(context, apiAuth));
    await context.dispose();
  },
});
