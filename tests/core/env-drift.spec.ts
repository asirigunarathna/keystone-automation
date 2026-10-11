import { expect, test } from '@playwright/test';
import { environmentDrift, secretKeysFor, type FrameworkConfig } from '../../src/core';

/** Environment drift (#263): the mistakes that make a run test the wrong system or leak credentials. */
const cfg = (env: string, web: string, api?: string) =>
  ({
    client: 'acme',
    env,
    web: { baseUrl: web },
    ...(api ? { api: { baseUrl: api } } : {}),
    adapters: {},
  }) as unknown as FrameworkConfig;

test('two environments pointing at the same system are drift when one of them sets it', () => {
  const findings = environmentDrift(
    {
      dev: { config: cfg('dev', 'https://dev.shop.test/', 'https://api.shared.test') },
      qa: { config: cfg('qa', 'https://dev.shop.test/', 'https://api.shared.test') },
      prod: { config: cfg('prod', 'https://shop.test/', 'https://api.shared.test') },
    },
    // qa copied dev's URL into its own block; the API URL comes from defaults for everyone.
    {
      dev: { web: { baseUrl: 'https://dev.shop.test/' } },
      qa: { web: { baseUrl: 'https://dev.shop.test/' } },
      prod: {},
    },
  );
  expect(findings).toEqual([
    {
      level: 'error',
      rule: 'shared-url',
      envs: ['dev', 'qa'],
      path: 'web.baseUrl',
      message: 'dev and qa resolve web.baseUrl to the same https://dev.shop.test/',
    },
  ]);
});

test('an environment silently inheriting another one’s system is drift', () => {
  const findings = environmentDrift(
    {
      dev: { config: cfg('dev', 'https://dev.shop.test/') },
      staging: { config: cfg('staging', 'https://dev.shop.test/') },
    },
    // defaults hold dev's URL; dev restates it, staging forgot to set its own.
    { dev: { web: { baseUrl: 'https://dev.shop.test/' } }, staging: {} },
  );
  expect(findings.map((f) => [f.rule, f.envs])).toEqual([['shared-url', ['dev', 'staging']]]);
});

test('invalid environments and credentials written into config are reported; references are fine', () => {
  const findings = environmentDrift(
    {
      dev: { config: cfg('dev', 'https://dev.shop.test/') },
      qa: { error: '✖ Invalid URL\n  → at web.baseUrl\nmore' },
    },
    {
      dev: { adapters: { slack: { options: { webhookToken: 'xoxb-real-token' } } } },
      qa: {
        adapters: {
          onepassword: { options: { map: { AUTH_ADMIN_PASSWORD: 'op://QA/admin/password' } } },
          // A keychain reference names service/account: still a reference, not a password.
          'macos-keychain': { options: { map: { FORGE_ADMIN_PASSWORD: 'acme-forge-admin/owner' } } },
        },
      },
    },
    { modules: { api: { apiKey: '<set in vault>' } } },
  );
  expect(findings).toEqual([
    {
      level: 'error',
      rule: 'invalid',
      envs: ['qa'],
      message: 'qa does not resolve: ✖ Invalid URL → at web.baseUrl',
    },
    {
      level: 'error',
      rule: 'secret-in-config',
      envs: ['dev'],
      path: 'adapters.slack.options.webhookToken',
      message:
        'dev sets adapters.slack.options.webhookToken in client.config.ts; read it from the secrets chain instead',
    },
  ]);
});

test('a client with distinct systems per environment has no findings', () => {
  expect(
    environmentDrift(
      {
        dev: { config: cfg('dev', 'https://dev.shop.test/') },
        prod: { config: cfg('prod', 'https://shop.test/') },
      },
      { dev: {}, prod: { web: { baseUrl: 'https://shop.test/' } } },
    ),
  ).toEqual([]);
});

test('secret sync takes the keys mapped by enabled secrets adapters only', () => {
  const config = {
    adapters: {
      onepassword: {
        enabled: true,
        options: { map: { AUTH_ADMIN_PASSWORD: 'op://a/b/c', API_TOKEN: 'op://a/b/d' } },
      },
      'aws-secrets-manager': { enabled: false, options: { map: { OLD_KEY: 'x' } } },
      slack: { enabled: true, options: { map: { NOT_A_SECRET: 'x' } } },
    },
  } as unknown as FrameworkConfig;
  expect(secretKeysFor(config, ['onepassword', 'aws-secrets-manager'])).toEqual([
    'API_TOKEN',
    'AUTH_ADMIN_PASSWORD',
  ]);
});
