/**
 * Public API. Client code imports only from here ("@framework"), so internals can evolve freely.
 * Composed from the selected modules: one import and one export line per module.
 */
import { mergeTests } from '@playwright/test';
import { test as apiTest } from './modules/api';
import { test as webTest } from './modules/web';
import { guardTags } from './runner/tag-guard';

export const test = guardTags(mergeTests(apiTest, webTest));
export { expect } from '@playwright/test';
export { z } from 'zod';

export * from './core';
export * from './modules/api';
export * from './modules/web';
