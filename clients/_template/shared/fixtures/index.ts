import { test as base } from '@framework';

/**
 * Client-wide fixtures (roles, sessions, shared data). Import `test` from this file in specs.
 * Sign in once per role (auth-session module): register how each role logs in, then use
 * `signedIn('<role>')` in tests; credentials come from AUTH_<ROLE>_USERNAME / AUTH_<ROLE>_PASSWORD.
 *   export const test = base.extend<object, AuthSessionOptions>({
 *     authRoles: [{ customer: signInAsCustomer }, { scope: 'worker' }],
 *   });
 */
export const test = base.extend({});
export { expect } from '@framework';
