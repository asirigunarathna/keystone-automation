import fs from 'node:fs';
import path from 'node:path';
import { test as base, type Page } from '@playwright/test';
import { FrameworkError, loadConfig, PROJECT_ROOT, resolveSecrets, useModule } from '@core';
import { z } from 'zod';
import { authSessionModule } from './module';

export interface Credentials {
  username: string;
  password: string;
}

/** How one role signs in, written by the client with its own flows (shared/fixtures). */
export type LoginFn = (page: Page, credentials: Credentials) => Promise<void>;

const optionsSchema = z.strictObject({
  enabled: z.boolean().default(true),
  version: z.string().optional(),
  /** Reuse a stored session for this long before signing in again. */
  maxAgeMinutes: z.number().int().positive().default(30),
});

/** Secret keys for a role: AUTH_<ROLE>_USERNAME and AUTH_<ROLE>_PASSWORD. */
export const credentialKeys = (role: string) => {
  const r = role.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  return { username: `AUTH_${r}_USERNAME`, password: `AUTH_${r}_PASSWORD` };
};

export interface AuthSessionFixtures {
  /** A fresh, isolated page already signed in as `role` (session cached per role, AUT-005). */
  signedIn: (role: string) => Promise<Page>;
}
export interface AuthSessionOptions {
  /** Login function per role; set by the client: `test.use({ authRoles: { admin: loginAsAdmin } })`. */
  authRoles: Record<string, LoginFn>;
}

export const test = base.extend<AuthSessionFixtures, AuthSessionOptions>({
  authRoles: [{}, { option: true, scope: 'worker' }],
  signedIn: async ({ browser, authRoles, baseURL: projectBaseUrl }, use) => {
    const config = loadConfig();
    useModule(authSessionModule.name, config);
    const { maxAgeMinutes } = optionsSchema.parse(config.modules[authSessionModule.name] ?? {});
    // The project's address: a further system's projects point at that system (#472).
    const baseURL = projectBaseUrl ?? config.web?.baseUrl;
    const secrets = resolveSecrets(config);
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];

    await use(async (role) => {
      const login = authRoles[role];
      if (!login) {
        throw new FrameworkError(
          `No login for role "${role}" (known: ${Object.keys(authRoles).join(', ') || 'none'})`,
          'AUTH_ROLE_UNKNOWN',
        );
      }
      const file = path.join(PROJECT_ROOT, '.auth', `${config.client}-${config.env}-${role}.json`);
      const fresh = fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < maxAgeMinutes * 60_000;
      if (!fresh) {
        const keys = credentialKeys(role);
        const [username, password] = await Promise.all([
          secrets.get(keys.username),
          secrets.get(keys.password),
        ]);
        if (!username || !password) {
          throw new FrameworkError(
            `Missing ${keys.username} or ${keys.password} for role "${role}"`,
            'AUTH_CREDENTIALS_MISSING',
          );
        }
        const ctx = await browser.newContext({ baseURL });
        await login(await ctx.newPage(), { username, password });
        fs.mkdirSync(path.dirname(file), { recursive: true });
        await ctx.storageState({ path: file });
        await ctx.close();
      }
      const ctx = await browser.newContext({ baseURL, storageState: file });
      contexts.push(ctx);
      return ctx.newPage();
    });
    for (const ctx of contexts) await ctx.close();
  },
});
