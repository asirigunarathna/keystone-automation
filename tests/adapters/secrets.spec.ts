import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, test, type TestInfo } from '@playwright/test';
import {
  listAdapters,
  resolveSecrets,
  type AdapterContext,
  type AdapterDescriptor,
  type SecretsProvider,
} from '../../src/core';
import {
  awsSecretsManager,
  azureKeyVault,
  bitwardenSecrets,
  gcpSecretManager,
  hashicorpVault,
  macosKeychain,
  onePasswordSecrets,
} from '../../src/adapters';

/**
 * Secrets adapters (#32) against fake provider CLIs on PATH and a local Vault, so the exact
 * commands, parsing and failure handling are proven without accounts. Live checks run per client.
 */
const FAKE = `#!/usr/bin/env node
const fs = require('fs');
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(process.argv.slice(2)) + '\\n');
if (process.env.FAKE_ERR) process.stderr.write(process.env.FAKE_ERR);
process.stdout.write(process.env.FAKE_OUT ?? '');
process.exit(Number(process.env.FAKE_EXIT ?? 0));
`;

type Env = Record<string, string | undefined>;

/** Runs fn with fake CLIs first on PATH and the given env; returns the argv each call received. */
async function withFakeCli<T>(
  info: TestInfo,
  tools: string[],
  env: Env,
  fn: () => Promise<T>,
): Promise<{ result: T; calls: string[][] }> {
  const dir = info.outputPath('bin');
  const log = path.join(dir, 'calls.log');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(dir, { recursive: true });
  writeFileSync(log, '');
  for (const tool of tools) {
    writeFileSync(path.join(dir, tool), FAKE);
    chmodSync(path.join(dir, tool), 0o755);
  }
  const vars: Env = { ...env, FAKE_LOG: log, PATH: `${dir}${path.delimiter}${process.env.PATH}` };
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    const result = await fn();
    const calls = readFileSync(log, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as string[]);
    return { result, calls };
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const create = (
  adapter: AdapterDescriptor<'secrets'>,
  options: Record<string, unknown>,
  secrets: Record<string, string> = {},
): SecretsProvider =>
  adapter.create({
    options,
    secrets: { get: (k: string) => secrets[k] },
  } as unknown as AdapterContext);

test('every provider is registered as a secrets adapter (#32)', () => {
  const names = listAdapters()
    .filter((a) => a.kind === 'secrets')
    .map((a) => a.name)
    .sort();
  expect(names).toEqual([
    'aws-secrets-manager',
    'azure-key-vault',
    'bitwarden',
    'gcp-secret-manager',
    'hashicorp-vault',
    'infisical',
    'macos-keychain',
    'onepassword',
  ]);
});

test('a secrets adapter needs a map of upper-case keys to references', () => {
  for (const options of [{}, { map: {} }, { map: { password: 'op://v/i/f' } }, { map: { PASSWORD: ' ' } }])
    expect(() => create(onePasswordSecrets, options)).toThrow(
      expect.objectContaining({ code: 'SECRETS_INVALID_OPTIONS' }),
    );
});

test('invalid references fail at creation, naming the key and never the reference', () => {
  const cases: [AdapterDescriptor<'secrets'>, string, Record<string, unknown>?][] = [
    [onePasswordSecrets, 'vault/item/field'],
    [bitwardenSecrets, 'not-a-uuid'],
    [azureKeyVault, 'kv-acme/name/extra', { vault: 'kv-acme' }],
    [azureKeyVault, 'bad_name!', { vault: 'kv-acme' }],
    [gcpSecretManager, 'db-password@next'],
    [hashicorpVault, '../sys/policy#value', { address: 'https://vault.example.test' }],
    [macosKeychain, '/leading-slash'],
  ];
  for (const [adapter, ref, extra = {}] of cases) {
    const error = (() => {
      try {
        create(adapter, { ...extra, map: { API_TOKEN: ref } });
      } catch (e) {
        return e as { code: string; message: string };
      }
      return undefined;
    })();
    expect(error, `${adapter.name} accepted ${ref}`).toMatchObject({ code: 'SECRETS_INVALID_OPTIONS' });
    expect(error?.message).toContain('API_TOKEN');
  }
});

test('1Password reads op:// references once per run, for mapped keys only', async ({}, info) => {
  const ref = 'op://Keystone CI/acme-admin/password';
  const { result, calls } = await withFakeCli(info, ['op'], { FAKE_OUT: 'p@ss word' }, async () => {
    const op = create(onePasswordSecrets, { account: 'acme', map: { AUTH_ADMIN_PASSWORD: ref } });
    return [await op.get('AUTH_ADMIN_PASSWORD'), await op.get('AUTH_ADMIN_PASSWORD'), await op.get('OTHER')];
  });
  expect(result).toEqual(['p@ss word', 'p@ss word', undefined]);
  expect(calls).toEqual([['read', '--no-newline', '--account', 'acme', ref]]);
});

test('Bitwarden Secrets Manager returns the value, or one field of a JSON value', async ({}, info) => {
  const id = '6c4b1e2a-0b6f-4d43-9a6e-2f1f0c7e9a11';
  const { result, calls } = await withFakeCli(
    info,
    ['bws'],
    { FAKE_OUT: JSON.stringify({ id, key: 'acme', value: '{"user":"qa","pass":"s3cret"}' }) },
    async () => {
      const bw = create(bitwardenSecrets, {
        serverUrl: 'https://vault.bitwarden.eu',
        map: { DB_PASSWORD: `${id}#pass`, DB_JSON: id },
      });
      return [await bw.get('DB_PASSWORD'), await bw.get('DB_JSON')];
    },
  );
  expect(result).toEqual(['s3cret', '{"user":"qa","pass":"s3cret"}']);
  expect(calls[0]).toEqual([
    'secret',
    'get',
    id,
    '--output',
    'json',
    '--server-url',
    'https://vault.bitwarden.eu',
  ]);
});

test('AWS Secrets Manager reads SecretString in a region and profile, trimming the CLI line break', async ({}, info) => {
  const { result, calls } = await withFakeCli(
    info,
    ['aws'],
    { FAKE_OUT: '{"username":"svc","password":"a b"}\n' },
    async () => {
      const aws = create(awsSecretsManager, {
        region: 'eu-west-2',
        profile: 'acme-sso',
        map: {
          DB_PASSWORD: 'acme/qa/db#password',
          DB_SECRET: 'arn:aws:secretsmanager:eu-west-2:1:secret:acme/qa/db',
        },
      });
      return [await aws.get('DB_PASSWORD'), await aws.get('DB_SECRET')];
    },
  );
  expect(result).toEqual(['a b', '{"username":"svc","password":"a b"}']);
  expect(calls[0]).toEqual([
    'secretsmanager',
    'get-secret-value',
    '--secret-id',
    'acme/qa/db',
    '--query',
    'SecretString',
    '--output',
    'text',
    '--region',
    'eu-west-2',
    '--profile',
    'acme-sso',
  ]);
});

test('AWS binary secrets are refused with a clear reason', async ({}, info) => {
  const { result } = await withFakeCli(info, ['aws'], { FAKE_OUT: 'None\n' }, () =>
    Promise.resolve(create(awsSecretsManager, { map: { CERT: 'acme/cert' } }).get('CERT')).catch((e) => e),
  );
  expect(result).toMatchObject({ code: 'SECRETS_READ_FAILED', message: expect.stringContaining('binary') });
});

test('Azure Key Vault reads from the configured vault or a vault named in the reference', async ({}, info) => {
  const { result, calls } = await withFakeCli(info, ['az'], { FAKE_OUT: 'v4lue\n' }, async () => {
    const kv = create(azureKeyVault, {
      vault: 'kv-acme-qa',
      map: { A: 'api-token', B: 'kv-shared/smtp-pass' },
    });
    return [await kv.get('A'), await kv.get('B')];
  });
  expect(result).toEqual(['v4lue', 'v4lue']);
  expect(calls.map((c) => [c[4], c[6]])).toEqual([
    ['kv-acme-qa', 'api-token'],
    ['kv-shared', 'smtp-pass'],
  ]);
  expect(calls[0]?.slice(-4)).toEqual(['--query', 'value', '--output', 'tsv']);
});

test('Azure Key Vault without a vault fails naming the key', async ({}, info) => {
  const { result } = await withFakeCli(info, ['az'], {}, () =>
    Promise.resolve(create(azureKeyVault, { map: { A: 'api-token' } }).get('A')).catch((e) => e),
  );
  expect(result).toMatchObject({ code: 'SECRETS_INVALID_OPTIONS', message: expect.stringContaining(' A') });
});

test('GCP Secret Manager reads a pinned version in a project and keeps the payload exact', async ({}, info) => {
  const { result, calls } = await withFakeCli(info, ['gcloud'], { FAKE_OUT: 'line1\n' }, async () =>
    create(gcpSecretManager, { project: 'acme-qa', map: { CERT: 'tls-cert@3', TOKEN: 'api-token' } }).get(
      'CERT',
    ),
  );
  expect(result).toBe('line1\n');
  expect(calls[0]).toEqual(['secrets', 'versions', 'access', '3', '--secret=tls-cert', '--project=acme-qa']);
});

test('macOS Keychain reads generic passwords locally and falls through elsewhere', async ({}, info) => {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
  const run = (os: string) =>
    withFakeCli(info, ['security'], { FAKE_OUT: 'k3y\n' }, async () => {
      Object.defineProperty(process, 'platform', { value: os });
      try {
        return await create(macosKeychain, { map: { API_TOKEN: 'acme-api/qa-bot' } }).get('API_TOKEN');
      } finally {
        Object.defineProperty(process, 'platform', platform);
      }
    });
  const mac = await run('darwin');
  expect(mac.result).toBe('k3y');
  expect(mac.calls[0]).toEqual(['find-generic-password', '-s', 'acme-api', '-a', 'qa-bot', '-w']);
  const linux = await run('linux');
  expect(linux.result).toBeUndefined();
  expect(linux.calls).toEqual([]);
});

test('a missing CLI names the tool and where to get it', async ({}, info) => {
  const { result } = await withFakeCli(info, [], { PATH: info.outputPath('empty') }, () =>
    Promise.resolve(create(onePasswordSecrets, { map: { A: 'op://v/i/f' } }).get('A')).catch((e) => e),
  );
  expect(result).toMatchObject({ code: 'SECRETS_TOOL_MISSING', message: expect.stringContaining('op CLI') });
});

test('a failed read reports the provider reason, never the value, and is retried', async ({}, info) => {
  const { result, calls } = await withFakeCli(
    info,
    ['op'],
    { FAKE_OUT: 'leaked-value', FAKE_ERR: '[ERROR] not signed in\nmore', FAKE_EXIT: '1' },
    async () => {
      const op = create(onePasswordSecrets, { map: { A: 'op://v/i/f' } });
      const first = await Promise.resolve(op.get('A')).catch((e: Error & { code: string }) => e);
      process.env.FAKE_EXIT = '0';
      process.env.FAKE_ERR = '';
      return [first, await op.get('A')] as const;
    },
  );
  const [error, retried] = result;
  expect(error).toMatchObject({
    code: 'SECRETS_READ_FAILED',
    message: expect.stringContaining('not signed in'),
  });
  expect((error as Error).message).not.toContain('leaked-value');
  expect((error as Error).message).not.toContain('more');
  expect(retried).toBe('leaked-value');
  expect(calls).toHaveLength(2);
});

test.describe('HashiCorp Vault', () => {
  let server: http.Server;
  let address: string;
  const seen: { url?: string; token?: string; namespace?: string }[] = [];

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      seen.push({
        url: req.url,
        token: req.headers['x-vault-token'] as string,
        namespace: req.headers['x-vault-namespace'] as string,
      });
      const reply = (status: number, body: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (req.headers['x-vault-token'] !== 'hvs.test') return reply(403, { errors: ['permission denied'] });
      if (req.url === '/v1/secret/data/acme/qa/db')
        return reply(200, { data: { data: { password: 'kv2', port: 5432 } } });
      if (req.url === '/v1/kv/acme/qa/db') return reply(200, { data: { value: 'kv1' } });
      return reply(404, { errors: [] });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  test.afterAll(() => new Promise<void>((r) => server.close(() => r())));

  test('reads KV v2 and v1 fields with the token and namespace headers', async () => {
    const v2 = create(
      hashicorpVault,
      { address, namespace: 'acme', map: { DB_PASSWORD: 'acme/qa/db#password', DB_PORT: 'acme/qa/db#port' } },
      { VAULT_TOKEN: 'hvs.test' },
    );
    const v1 = create(
      hashicorpVault,
      { address, mount: 'kv', kvVersion: 1, map: { DB: 'acme/qa/db' } },
      { VAULT_TOKEN: 'hvs.test' },
    );
    expect([await v2.get('DB_PASSWORD'), await v2.get('DB_PORT'), await v1.get('DB')]).toEqual([
      'kv2',
      '5432',
      'kv1',
    ]);
    expect(seen[0]).toEqual({ url: '/v1/secret/data/acme/qa/db', token: 'hvs.test', namespace: 'acme' });
  });

  test('missing token, missing secret, missing field and denied policy fail with their own codes', async () => {
    const read = (map: Record<string, string>, token?: string) =>
      Promise.resolve(
        create(hashicorpVault, { address, map }, token ? { VAULT_TOKEN: token } : {}).get(
          Object.keys(map)[0]!,
        ),
      ).catch((e) => e);
    expect(await read({ A: 'acme/qa/db#password' })).toMatchObject({ code: 'SECRETS_AUTH_MISSING' });
    expect(await read({ A: 'acme/qa/none' }, 'hvs.test')).toMatchObject({ code: 'SECRETS_NOT_FOUND' });
    expect(await read({ A: 'acme/qa/db#user' }, 'hvs.test')).toMatchObject({ code: 'SECRETS_NOT_FOUND' });
    expect(await read({ A: 'acme/qa/db' }, 'wrong')).toMatchObject({
      code: 'SECRETS_READ_FAILED',
      message: expect.stringContaining('token policy'),
    });
  });

  test('plain http is refused except for a local dev server', () => {
    expect(() => create(hashicorpVault, { address: 'http://vault.example.test', map: { A: 'a' } })).toThrow(
      expect.objectContaining({ code: 'SECRETS_INVALID_OPTIONS' }),
    );
    expect(() =>
      create(hashicorpVault, { address: 'https://vault.example.test', map: { A: 'a' } }),
    ).not.toThrow();
  });
});

test('the run chain asks the vault for mapped keys and the environment for the rest', async ({}, info) => {
  const { result } = await withFakeCli(
    info,
    ['op'],
    { FAKE_OUT: 'from-vault', CI_ONLY: 'from-env' },
    async () => {
      const secrets = resolveSecrets({
        adapters: { onepassword: { enabled: true, options: { map: { AUTH_ADMIN_PASSWORD: 'op://v/i/f' } } } },
      });
      return [
        await secrets.get('AUTH_ADMIN_PASSWORD'),
        await secrets.get('CI_ONLY'),
        await secrets.get('NOPE'),
      ];
    },
  );
  expect(result).toEqual(['from-vault', 'from-env', undefined]);
});
