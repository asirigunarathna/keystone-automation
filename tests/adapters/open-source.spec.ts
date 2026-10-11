import { createHmac } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type {
  AdapterContext,
  CiContextProvider,
  Notifier,
  RunResult,
  RunSummary,
  SecretsProvider,
} from '../../src/core';
import {
  giteaActions,
  githubActions,
  infisicalSecrets,
  mattermostNotifier,
  ntfyNotifier,
  webhookNotifier,
} from '../../src/adapters';

/** Open-source integration options (ADR 0017, #461): notifiers, Gitea/Forgejo CI, Infisical. */
const ctx = (options: Record<string, unknown> = {}, secrets: Record<string, string> = {}) =>
  ({ options, secrets: { get: (k: string) => secrets[k] } }) as unknown as AdapterContext;
const failed = {
  status: 'failed',
  total: 3,
  passed: 2,
  failed: 1,
  flaky: 0,
  skipped: 0,
  durationMs: 90_000,
} as RunSummary;
const passed = { ...failed, status: 'passed', passed: 3, failed: 0 } as RunSummary;
const run = {
  id: 'r1',
  client: 'acme',
  env: 'qa',
  status: 'failed',
  ci: { system: 'gitea-actions', runUrl: 'https://forge.test/acme/tests/actions/runs/7' },
  suites: [{ cases: [{ title: 'Checkout › pays', status: 'failed' }] }],
} as unknown as RunResult;

async function receiver() {
  const got: { url: string; headers: http.IncomingHttpHeaders; body: string }[] = [];
  const s = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      got.push({ url: req.url!, headers: req.headers, body });
      res.end('ok');
    });
  });
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`,
    got,
    close: () => new Promise<void>((r) => s.close(() => r())),
  };
}

test('Mattermost gets a markdown summary through its incoming webhook, failures only', async () => {
  const r = await receiver();
  try {
    const mm = mattermostNotifier.create(ctx({}, { MATTERMOST_WEBHOOK_URL: `${r.url}/hooks/x` })) as Notifier;
    await mm.notify(passed, run);
    await mm.notify(failed, run);
  } finally {
    await r.close();
  }
  expect(r.got).toHaveLength(1);
  expect(JSON.parse(r.got[0]!.body)).toEqual({
    username: 'Keystone',
    text: '#### Keystone acme/qa: FAILED\n2 passed · 1 failed · 0 flaky · 0 skipped (2 min)\n- Checkout › pays\n[Open the run](https://forge.test/acme/tests/actions/runs/7)',
  });
});

test('ntfy pushes to the secret topic with priority, link and token', async () => {
  const r = await receiver();
  try {
    await (
      ntfyNotifier.create(
        ctx({ server: r.url }, { NTFY_TOPIC: 'keystone-acme-x9f2', NTFY_TOKEN: 'tk' }),
      ) as Notifier
    ).notify(failed, run);
  } finally {
    await r.close();
  }
  expect(r.got[0]).toMatchObject({
    url: '/keystone-acme-x9f2',
    headers: {
      title: 'Keystone acme/qa: FAILED',
      priority: 'high',
      click: run.ci!.runUrl,
      authorization: 'Bearer tk',
    },
  });
  expect(r.got[0]!.body).toContain('• Checkout › pays');
});

test('the webhook notifier signs its JSON body so receivers can reject forgeries', async () => {
  const r = await receiver();
  try {
    await (
      webhookNotifier.create(ctx({}, { WEBHOOK_URL: `${r.url}/n8n`, WEBHOOK_SECRET: 's3cret' })) as Notifier
    ).notify(failed, run);
  } finally {
    await r.close();
  }
  const { body, headers } = r.got[0]!;
  expect(JSON.parse(body)).toMatchObject({
    event: 'keystone.run.finished',
    run: { client: 'acme', status: 'failed' },
    summary: { failed: 1 },
  });
  expect(headers['x-keystone-signature']).toBe(
    `sha256=${createHmac('sha256', 's3cret').update(body).digest('hex')}`,
  );
});

test('Gitea and Forgejo runs are theirs, not GitHub’s', () => {
  const saved = { ...process.env };
  try {
    Object.assign(process.env, {
      GITHUB_ACTIONS: 'true',
      GITEA_ACTIONS: 'true',
      GITHUB_SERVER_URL: 'https://forge.test',
      GITHUB_REPOSITORY: 'acme/tests',
      GITHUB_RUN_NUMBER: '7',
      GITHUB_REF_NAME: 'main',
      GITHUB_SHA: 'abc',
      GITHUB_EVENT_NAME: 'push',
    });
    // Isolated from the CI running this test, which sets its own pull-request ref.
    delete process.env.FORGEJO_ACTIONS;
    delete process.env.GITHUB_HEAD_REF;
    const detect = (a: { create: (c: AdapterContext) => unknown }) =>
      (a.create(ctx()) as CiContextProvider).detect();
    expect(detect(giteaActions)).toEqual({
      system: 'gitea-actions',
      branch: 'main',
      commit: 'abc',
      trigger: 'push',
      runUrl: 'https://forge.test/acme/tests/actions/runs/7',
    });
    expect(detect(githubActions)).toBeUndefined();
    process.env.FORGEJO_ACTIONS = 'true';
    expect(detect(giteaActions)?.system).toBe('forgejo-actions');
  } finally {
    process.env = saved;
  }
});

test('Infisical reads a secret by name and folder through its CLI', async ({}, info) => {
  const dir = info.outputPath('bin');
  mkdirSync(dir, { recursive: true });
  const log = path.join(dir, 'calls.log');
  writeFileSync(
    path.join(dir, 'infisical'),
    `#!/usr/bin/env node\nrequire('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n');\nprocess.stdout.write('v4lue\\n');\n`,
  );
  chmodSync(path.join(dir, 'infisical'), 0o755);
  const PATH = process.env.PATH;
  process.env.PATH = `${dir}${path.delimiter}${PATH}`;
  try {
    const box = infisicalSecrets.create(
      ctx({
        env: 'qa',
        projectId: 'p1',
        domain: 'https://secrets.acme.test/api',
        map: { DB_PASSWORD: '/payments/DB_PASSWORD', API_KEY: 'API_KEY' },
      }),
    ) as SecretsProvider;
    expect([await box.get('DB_PASSWORD'), await box.get('API_KEY')]).toEqual(['v4lue', 'v4lue']);
  } finally {
    process.env.PATH = PATH;
  }
  expect(
    readFileSync(log, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as string[]),
  ).toEqual([
    [
      'secrets',
      'get',
      'DB_PASSWORD',
      '--plain',
      '--env=qa',
      '--path=/payments',
      '--projectId=p1',
      '--domain=https://secrets.acme.test/api',
    ],
    [
      'secrets',
      'get',
      'API_KEY',
      '--plain',
      '--env=qa',
      '--path=/',
      '--projectId=p1',
      '--domain=https://secrets.acme.test/api',
    ],
  ]);
  expect(() => infisicalSecrets.create(ctx({ map: { A: '../x y' } }))).toThrow(
    expect.objectContaining({ code: 'SECRETS_INVALID_OPTIONS' }),
  );
});
