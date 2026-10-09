import fs from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect } from '@playwright/test';
import { loadConfig, PROJECT_ROOT } from '../../../src/core';
import {
  authSessionModule,
  credentialKeys,
  test as authTest,
  type LoginFn,
} from '../../../src/modules/auth-session';

let server: Server;
let origin = '';
let logins = 0;
authTest.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url?.startsWith('/login')) {
      logins += 1;
      res.writeHead(200, { 'set-cookie': 'session=ok; Path=/', 'content-type': 'text/html' });
      res.end('<h1>Signed in</h1>');
    } else {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(req.headers.cookie?.includes('session=ok') ? '<h1>Welcome back</h1>' : '<h1>Anonymous</h1>');
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(process.env, { AUTH_SELFTEST_USERNAME: 'probe', AUTH_SELFTEST_PASSWORD: 'probe' });
  const { client, env } = loadConfig();
  fs.rmSync(path.join(PROJECT_ROOT, '.auth', `${client}-${env}-selftest.json`), { force: true });
});
authTest.afterAll(() => new Promise<void>((r) => server.close(() => r())));

const signIn: LoginFn = async (page, { username }) => {
  expect(username).toBe('probe');
  await page.goto(`${origin}/login`);
};
const test = authTest.extend<object, { authRoles: Record<string, LoginFn> }>({
  authRoles: [{ selftest: signIn }, { scope: 'worker' }],
});

test.describe('auth-session module', () => {
  test.describe.configure({ mode: 'serial' });

  test('declares itself and the secret keys per role', () => {
    expect(authSessionModule).toMatchObject({ name: 'auth-session', status: 'experimental' });
    expect(credentialKeys('order-admin')).toEqual({
      username: 'AUTH_ORDER_ADMIN_USERNAME',
      password: 'AUTH_ORDER_ADMIN_PASSWORD',
    });
  });

  test('signs in once and reuses the stored session', async ({ signedIn }) => {
    const first = await signedIn('selftest');
    await first.goto(`${origin}/`);
    await expect(first.getByRole('heading')).toHaveText('Welcome back');
    const second = await signedIn('selftest');
    await second.goto(`${origin}/`);
    await expect(second.getByRole('heading')).toHaveText('Welcome back');
    expect(logins).toBe(1);
  });

  test('rejects unknown roles and missing credentials', async ({ signedIn }) => {
    await expect(signedIn('nobody')).rejects.toThrow(/No login for role "nobody"/);
    delete process.env.AUTH_SELFTEST_USERNAME;
    const { client, env } = loadConfig();
    fs.rmSync(path.join(PROJECT_ROOT, '.auth', `${client}-${env}-selftest.json`), { force: true });
    await expect(signedIn('selftest')).rejects.toThrow(/Missing AUTH_SELFTEST_USERNAME/);
  });
});
