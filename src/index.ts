/**
 * Public API. Client code imports only from here ("@framework"), so internals can evolve freely.
 * Composed from the selected modules: one import and one export line per module.
 */
import { mergeTests } from '@playwright/test';
import { test as apiTest } from './modules/api';
import { test as apiLayersTest } from './modules/api-layers';
import { test as authSessionTest } from './modules/auth-session';
import { test as webTest } from './modules/web';
import { guardKnownFailures } from './runner/known-failures';
import { guardTags } from './runner/tag-guard';

export const test = guardKnownFailures(
  guardTags(mergeTests(apiTest, apiLayersTest, authSessionTest, webTest)),
);
export { expect } from '@playwright/test';
export type { Locator, Page } from '@playwright/test';
export { z } from 'zod';

export * from './core';
export { step } from './runner/steps';
export * from './modules/api';
export * from './modules/api-layers';
export * from './modules/auth-session';
export * from './modules/web';
