import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import type { AdapterContext, CiContextProvider, Notifier, RunResult, RunSummary } from '../../src/core';
import { azureDevOps, gitlabCi, jenkins, slackNotifier, teamsNotifier } from '../../src/adapters';

const withEnv = (vars: Record<string, string>, fn: () => void) => {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  try {
    fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
};
const ctx = (options: Record<string, unknown> = {}, secrets: Record<string, string> = {}) =>
  ({ options, secrets: { get: (k: string) => secrets[k] } }) as unknown as AdapterContext;

test('CI adapters read branch, commit, trigger and run URL from their own environment (#31)', () => {
  const detect = (a: { create: (c: AdapterContext) => unknown }) =>
    (a.create(ctx()) as CiContextProvider).detect();
  withEnv(
    {
      GITLAB_CI: 'true',
      CI_COMMIT_REF_NAME: 'acme-dev',
      CI_COMMIT_SHA: 'abc',
      CI_PIPELINE_SOURCE: 'push',
      CI_JOB_URL: 'https://gl/job/1',
    },
    () =>
      expect(detect(gitlabCi)).toEqual({
        system: 'gitlab-ci',
        branch: 'acme-dev',
        commit: 'abc',
        trigger: 'push',
        runUrl: 'https://gl/job/1',
      }),
  );
  withEnv(
    {
      TF_BUILD: 'True',
      BUILD_SOURCEBRANCHNAME: 'acme-stage',
      BUILD_SOURCEVERSION: 'def',
      BUILD_REASON: 'IndividualCI',
      SYSTEM_COLLECTIONURI: 'https://dev.azure.com/acme/',
      SYSTEM_TEAMPROJECT: 'shop',
      BUILD_BUILDID: '42',
    },
    () =>
      expect(detect(azureDevOps)).toMatchObject({
        system: 'azure-devops',
        branch: 'acme-stage',
        runUrl: 'https://dev.azure.com/acme/shop/_build/results?buildId=42',
      }),
  );
  withEnv(
    {
      JENKINS_URL: 'https://ci/',
      BRANCH_NAME: 'acme-dev',
      GIT_COMMIT: 'fed',
      BUILD_URL: 'https://ci/job/7/',
    },
    () =>
      expect(detect(jenkins)).toMatchObject({
        system: 'jenkins',
        branch: 'acme-dev',
        trigger: 'build',
        runUrl: 'https://ci/job/7/',
      }),
  );
});

const summary = (status: string, failed: number) =>
  ({ status, total: 3, passed: 3 - failed, failed, flaky: 0, skipped: 0, durationMs: 90_000 }) as RunSummary;
const run = {
  client: 'acme',
  env: 'staging',
  ci: { system: 'gitlab-ci', runUrl: 'https://gl/job/1' },
  suites: [{ cases: [{ title: 'Checkout › pays', status: 'failed' }] }],
} as unknown as RunResult;

test('notifiers post failures to their webhook, stay quiet on green, and need the secret (#30)', async () => {
  const received: unknown[] = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      received.push(JSON.parse(body));
      res.end('ok');
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`;
  try {
    const slack = slackNotifier.create(ctx({}, { SLACK_WEBHOOK_URL: url })) as Notifier;
    const teams = teamsNotifier.create(ctx({}, { TEAMS_WEBHOOK_URL: url })) as Notifier;
    await slack.notify(summary('passed', 0), run);
    expect(received).toEqual([]);
    await slack.notify(summary('failed', 1), run);
    await teams.notify(summary('failed', 1), run);
    expect((received[0] as { text: string }).text).toContain(
      '*Keystone acme/staging: FAILED*\n2 passed · 1 failed',
    );
    expect(JSON.stringify(received[1])).toContain('application/vnd.microsoft.card.adaptive');
    const unset = slackNotifier.create(ctx()) as Notifier;
    await expect(unset.notify(summary('failed', 1), run)).rejects.toThrow(/webhook secret is not set/);
  } finally {
    server.close();
  }
});
