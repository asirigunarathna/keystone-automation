import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import type { AdapterContext, Reporter, RunResult } from '../../src/core';
import { azureTestPlansReporter, testrailReporter, xrayReporter } from '../../src/adapters';
import { toolCases } from '../../src/adapters/test-management/shared';

/**
 * Test management adapters (#117) against a local stand-in that answers like each tool's API,
 * so requests, mapping and status translation are proven without accounts.
 */
const run = (
  cases: { tc?: string; status: string; layer?: string; error?: string; ms?: number }[],
): RunResult =>
  ({
    schemaVersion: '1.1.0',
    coreVersion: '1.15.0',
    id: 'run-1',
    client: 'acme',
    env: 'qa',
    status: 'failed',
    startedAt: '2026-10-10T10:00:00.000Z',
    finishedAt: '2026-10-10T10:05:00.000Z',
    durationMs: 300_000,
    ci: { system: 'github-actions', runUrl: 'https://ci.example.test/runs/7', commit: 'abc123' },
    modules: [],
    diagnostics: [],
    suites: cases.map((c, i) => ({
      id: `s${i}`,
      name: c.layer ? 'mobile' : 'web-chromium',
      module: 'web',
      ...(c.layer ? { layer: c.layer } : {}),
      cases: [
        {
          id: `c${i}`,
          title: `case ${i}`,
          tags: [],
          ...(c.tc ? { testCaseId: c.tc } : {}),
          requirements: [],
          status: c.status,
          durationMs: c.ms ?? 1_500,
          retries: 0,
          ...(c.error ? { error: { message: `${c.error}\n    at stack` } } : {}),
          steps: [
            {
              title: 'Pay',
              status: c.status,
              durationMs: 10,
              expected: 'order paid',
              actual: c.error ?? 'as expected',
              steps: [],
            },
          ],
          metrics: [],
          artifacts: [],
        },
      ],
    })),
  }) as unknown as RunResult;

interface Seen {
  method: string;
  url: string;
  auth?: string;
  body: unknown;
}

/** A stand-in tool: routes "METHOD /path" to a JSON reply and records every request. */
async function standIn(routes: Record<string, unknown>) {
  const seen: Seen[] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      seen.push({
        method: req.method!,
        url: req.url!,
        auth: req.headers.authorization,
        body: raw ? JSON.parse(raw) : undefined,
      });
      const key = `${req.method} ${req.url!.split('?')[0]}`;
      const route = Object.keys(routes).find(
        (r) => r === key || (r.endsWith('*') && key.startsWith(r.slice(0, -1))),
      );
      res.writeHead(route ? 200 : 404, { 'content-type': 'application/json' });
      res.end(JSON.stringify(route ? routes[route] : { message: `no route ${key}` }));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, seen, close: () => new Promise<void>((r) => server.close(() => r())) };
}

const logs: string[] = [];
const ctx = (options: Record<string, unknown>, secrets: Record<string, string>) =>
  ({
    options,
    secrets: { get: (k: string) => secrets[k] },
    log: {
      info: (m: string) => logs.push(m),
      warn: (m: string) => logs.push(`warn ${m}`),
      error: () => {},
      debug: () => {},
    },
  }) as unknown as AdapterContext;
const reporter = (
  a: { create: (c: AdapterContext) => unknown },
  options: Record<string, unknown>,
  secrets: Record<string, string>,
) => a.create(ctx(options, secrets)) as Reporter;

test('a case run on several projects reports its worst outcome, with steps and the run link', () => {
  const { cases, unmapped } = toolCases(
    run([
      { tc: 'ACME-1', status: 'passed' },
      { tc: 'ACME-1', status: 'failed', layer: 'emulation:Pixel 7', error: 'expected "Paid"' },
      { tc: 'TC-LOCAL-9', status: 'passed' },
      { status: 'passed' },
    ]),
    (id) => (/^ACME-/.test(id) ? id : undefined),
  );
  expect(unmapped).toEqual(['TC-LOCAL-9']);
  expect(cases).toHaveLength(1);
  expect(cases[0]).toMatchObject({ key: 'ACME-1', status: 'failed', error: 'expected "Paid"' });
  expect(cases[0]!.comment).toBe(
    [
      'Keystone acme/qa: failed on web-chromium, mobile (emulation:Pixel 7)',
      'Error: expected "Paid"',
      '- ✗ Pay (expected: order paid; actual: expected "Paid")',
      'Run: https://ci.example.test/runs/7',
    ].join('\n'),
  );
});

test('Xray Cloud authenticates with the API key, then imports one execution against Jira keys', async () => {
  const tool = await standIn({
    'POST /api/v2/authenticate': 'xray-token',
    'POST /api/v2/import/execution': { key: 'ACME-99' },
  });
  try {
    await reporter(
      xrayReporter,
      { baseUrl: tool.url, projectKey: 'ACME', testPlanKey: 'ACME-50', ids: { 'TC-LOCAL-9': 'ACME-7' } },
      { XRAY_CLIENT_ID: 'id', XRAY_CLIENT_SECRET: 'secret' },
    ).onRunEnd(
      run([
        { tc: 'ACME-1', status: 'passed' },
        { tc: 'TC-LOCAL-9', status: 'timedOut' },
        { tc: 'ACME-3', status: 'skipped' },
      ]),
    );
  } finally {
    await tool.close();
  }
  expect(tool.seen[0]).toMatchObject({
    url: '/api/v2/authenticate',
    body: { client_id: 'id', client_secret: 'secret' },
  });
  expect(tool.seen[1]).toMatchObject({
    url: '/api/v2/import/execution',
    auth: 'Bearer xray-token',
    body: {
      info: {
        project: 'ACME',
        testPlanKey: 'ACME-50',
        testEnvironments: ['qa'],
        startDate: '2026-10-10T10:00:00.000Z',
      },
      tests: [
        { testKey: 'ACME-1', status: 'PASSED' },
        { testKey: 'ACME-7', status: 'FAILED' },
        { testKey: 'ACME-3', status: 'TODO' },
      ],
    },
  });
});

test('Xray Data Center imports with a personal access token and its own status names', async () => {
  const tool = await standIn({ 'POST /rest/raven/2.0/import/execution': {} });
  try {
    await reporter(
      xrayReporter,
      { edition: 'datacenter', jiraUrl: tool.url, testExecutionKey: 'ACME-80' },
      { XRAY_TOKEN: 'pat' },
    ).onRunEnd(run([{ tc: 'ACME-1', status: 'failed', error: 'boom' }]));
  } finally {
    await tool.close();
  }
  expect(tool.seen).toHaveLength(1);
  expect(tool.seen[0]).toMatchObject({
    auth: 'Bearer pat',
    body: { testExecutionKey: 'ACME-80', tests: [{ testKey: 'ACME-1', status: 'FAIL' }] },
  });
});

test('TestRail creates a run with the mapped cases and adds one result each', async () => {
  const tool = await standIn({
    'POST /index.php': { id: 321 },
  });
  try {
    await reporter(
      testrailReporter,
      { url: tool.url, projectId: 4, suiteId: 9, closeRun: true },
      { TESTRAIL_USERNAME: 'qa@acme.test', TESTRAIL_API_KEY: 'key' },
    ).onRunEnd(
      run([
        { tc: 'C11', status: 'passed', ms: 65_000 },
        { tc: 'C12', status: 'failed', error: 'boom' },
        { tc: 'C13', status: 'skipped' },
        { tc: 'TC-LOCAL-9', status: 'passed' },
      ]),
    );
  } finally {
    await tool.close();
  }
  expect(tool.seen.map((s) => s.url)).toEqual([
    '/index.php?/api/v2/add_run/4',
    '/index.php?/api/v2/add_results_for_cases/321',
    '/index.php?/api/v2/close_run/321',
  ]);
  expect(tool.seen[0]!.auth).toBe(`Basic ${Buffer.from('qa@acme.test:key').toString('base64')}`);
  expect(tool.seen[0]!.body).toMatchObject({ include_all: false, case_ids: [11, 12], suite_id: 9 });
  expect(tool.seen[1]!.body).toMatchObject({
    results: [
      { case_id: 11, status_id: 1, elapsed: '1m 5s', version: 'abc123' },
      { case_id: 12, status_id: 5, elapsed: '2s' },
    ],
  });
  expect(logs.some((l) => l.includes('warn 1 case(s) have no TestRail id: TC-LOCAL-9'))).toBe(true);
});

test('Azure Test Plans runs on the test points of the plan and completes each result', async () => {
  const base = '/Acme%20Shop/_apis';
  const tool = await standIn({
    [`GET ${base}/testplan/Plans/7/Suites/8/TestPoint`]: {
      value: [
        { id: 501, testCaseReference: { id: 1001 } },
        { id: 502, testCaseReference: { id: 1002 } },
      ],
    },
    [`POST ${base}/test/runs`]: { id: 900 },
    [`GET ${base}/test/runs/900/results`]: {
      value: [
        { id: 100000, testCase: { id: '1001' } },
        { id: 100001, testCase: { id: '1002' } },
      ],
    },
    [`PATCH ${base}/test/runs/900*`]: {},
  });
  try {
    await reporter(
      azureTestPlansReporter,
      { organizationUrl: tool.url, project: 'Acme Shop', planId: 7, suiteId: 8 },
      { AZURE_DEVOPS_PAT: 'pat' },
    ).onRunEnd(
      run([
        { tc: '1001', status: 'passed' },
        { tc: '1002', status: 'timedOut', error: 'took too long' },
        { tc: '1003', status: 'passed' },
      ]),
    );
  } finally {
    await tool.close();
  }
  expect(tool.seen.map((s) => `${s.method} ${s.url.split('?')[0]}`)).toEqual([
    `GET ${base}/testplan/Plans/7/Suites/8/TestPoint`,
    `POST ${base}/test/runs`,
    `GET ${base}/test/runs/900/results`,
    `PATCH ${base}/test/runs/900/results`,
    `PATCH ${base}/test/runs/900`,
  ]);
  expect(tool.seen[0]!.auth).toBe(`Basic ${Buffer.from(':pat').toString('base64')}`);
  expect(tool.seen[1]!.body).toMatchObject({ automated: true, plan: { id: '7' }, pointIds: [501, 502] });
  expect(tool.seen[3]!.body).toEqual([
    expect.objectContaining({ id: 100000, outcome: 'Passed', state: 'Completed' }),
    expect.objectContaining({ id: 100001, outcome: 'Timeout', errorMessage: 'took too long' }),
  ]);
  expect(logs.some((l) => l.includes('not in plan 7 suite 8: 1003'))).toBe(true);
});

test('missing secrets, plain http and tool errors fail with codes, never with credentials', async () => {
  const noSecret = reporter(xrayReporter, { baseUrl: 'https://xray.example.test' }, {});
  await expect(noSecret.onRunEnd(run([{ tc: 'ACME-1', status: 'passed' }]))).rejects.toMatchObject({
    code: 'TM_AUTH_MISSING',
  });
  const plain = reporter(
    testrailReporter,
    { url: 'http://testrail.example.test', projectId: 1 },
    { TESTRAIL_USERNAME: 'u', TESTRAIL_API_KEY: 'k' },
  );
  await expect(plain.onRunEnd(run([{ tc: 'C1', status: 'passed' }]))).rejects.toMatchObject({
    code: 'TM_INVALID_OPTIONS',
  });
  const tool = await standIn({});
  try {
    const failing = reporter(
      testrailReporter,
      { url: tool.url, projectId: 1 },
      { TESTRAIL_USERNAME: 'u', TESTRAIL_API_KEY: 's3cret' },
    );
    const error = await Promise.resolve(failing.onRunEnd(run([{ tc: 'C1', status: 'passed' }]))).catch(
      (e: Error & { code: string }) => e,
    );
    expect(error).toMatchObject({
      code: 'TM_REQUEST_FAILED',
      message: expect.stringContaining('answered 404'),
    });
    expect((error as Error).message).not.toContain('s3cret');
  } finally {
    await tool.close();
  }
});

test('a run without mapped cases calls no tool', async () => {
  const tool = await standIn({});
  try {
    await reporter(testrailReporter, { url: tool.url, projectId: 1 }, {}).onRunEnd(
      run([{ status: 'passed' }]),
    );
  } finally {
    await tool.close();
  }
  expect(tool.seen).toEqual([]);
});
