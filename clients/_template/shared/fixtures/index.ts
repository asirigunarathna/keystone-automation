import { test as base } from '@framework';

/**
 * Client-wide fixtures (roles, sessions, shared data). Extend here, then import `test` from this
 * file in specs that need them, e.g. override API auth for every test:
 *   apiAuth: async ({}, use) => use(bearerToken(process.env.__CLIENT___TOKEN ?? '')),
 */
export const test = base.extend({});
export { expect } from '@framework';
