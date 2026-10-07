/**
 * Public API. Client code imports only from here ("@framework"), so internals can evolve freely.
 * Add a capability by composing its module's `test` below.
 */
import { mergeTests } from '@playwright/test';
import { test as apiTest } from './modules/api';
import { test as webTest } from './modules/web';

export const test = mergeTests(webTest, apiTest);
export { expect } from '@playwright/test';
export { z } from 'zod';

export * from './core';
export {
  BasePage,
  BaseComponent,
  webModule,
  PAGE_READY_METRIC,
  type PageConstructor,
  type WebFixtures,
  type WebModuleOptions,
} from './modules/web';
export {
  ApiClient,
  apiModule,
  apiKey,
  basicAuth,
  bearerToken,
  noAuth,
  type ApiFixtures,
  type ApiResult,
  type AuthStrategy,
  type HttpMethod,
  type RequestOptions,
} from './modules/api';
