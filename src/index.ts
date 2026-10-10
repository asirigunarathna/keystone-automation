/**
 * Public API. Client code imports only from here ("@framework"), so internals can evolve freely.
 * Composed from the selected modules: one import and one export line per module.
 */
import { mergeTests } from '@playwright/test';
// Registers the shared adapters in every process that loads tests, so fixtures resolve secrets
// through the client's vault (#32), not only the reporter.
import './adapters';
import { test as a11yTest } from './modules/a11y';
import { test as apiTest } from './modules/api';
import { test as apiLayersTest } from './modules/api-layers';
import { test as authSessionTest } from './modules/auth-session';
import { test as dataTest } from './modules/data';
import { test as mailTest } from './modules/mail';
import { test as mobileTest } from './modules/mobile';
import { test as perfTest } from './modules/perf';
import { test as renderTest } from './modules/render';
import { test as responsiveTest } from './modules/responsive';
import { test as securityTest } from './modules/security';
import { test as visualTest } from './modules/visual';
import { test as webTest } from './modules/web';
import { guardKnownFailures } from './runner/known-failures';
import { guardTags } from './runner/tag-guard';

export const test = guardKnownFailures(
  guardTags(
    mergeTests(
      a11yTest,
      apiTest,
      apiLayersTest,
      authSessionTest,
      dataTest,
      mailTest,
      mobileTest,
      perfTest,
      renderTest,
      responsiveTest,
      securityTest,
      visualTest,
      webTest,
    ),
  ),
);
export { expect } from '@playwright/test';
export type { Locator, Page } from '@playwright/test';
export { z } from 'zod';

export * from './core';
export { step } from './runner/steps';
export * from './modules/a11y';
export * from './modules/api';
export * from './modules/api-layers';
export * from './modules/auth-session';
export * from './modules/data';
export * from './modules/mail';
export * from './modules/mobile';
export * from './modules/perf';
export * from './modules/render';
export * from './modules/responsive';
export * from './modules/security';
export * from './modules/visual';
export * from './modules/web';
