import { test as base, type AuthSessionOptions } from '@framework';
import { signInToShop } from '../../domains/accounts/flows/account.flow';

/**
 * Client-wide fixtures: how each role signs in (auth-session module, #42). Credentials come from
 * AUTH_<ROLE>_USERNAME / AUTH_<ROLE>_PASSWORD (secrets or the untracked .env.<env>), never code.
 */
export const test = base.extend<object, AuthSessionOptions>({
  authRoles: [{ admin: signInToShop }, { scope: 'worker' }],
});
export { expect } from '@framework';
