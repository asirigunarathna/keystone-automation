import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import type { AdapterContext, Reporter, RunResult } from '../../src/core';
import { kiwiTcmsReporter, qaseReporter, testlinkReporter } from '../../src/adapters';
import { xmlRpcCall } from '../../src/adapters/test-management/testlink';

/** Open-source and free test management tools (#117, ADR 0017) against stand-ins of their APIs. */
const run = (cases: { tc: string; status: string }[]): RunResult =>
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
    modules: [],
    diagnostics: [],
    suites: [
      {
        id: 's',
        name: 'api',
        module: 'api',
        cases: cases.map((c, i) => ({
          id: `c${i}`,
          title: `case ${i}`,
          tags: [],
          testCaseId: c.tc,
          requirements: [],
          status: c.status,
          durationMs: 1_200,
          retries: 0,
          steps: [],
          metrics: [],
          artifacts: [],
        })),
      },
    ],
  }) as unknown as RunResult;

async function server(
  handle: (
    req: http.IncomingMessage,
    body: string,
  ) => { status?: number; headers?: Record<string, string>; body: string },
) {
  const seen: { url: string; body: string; cookie?: string; token?: string }[] = [];
  const s = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      seen.push({ url: req.url!, body, cookie: req.headers.cookie, token: req.headers.token as string });
      const out = handle(req, body);
      res.writeHead(out.status ?? 200, { 'content-type': 'application/json', ...out.headers });
      res.end(out.body);
    });
  });
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`,
    seen,
    close: () => new Promise<void>((r) => s.close(() => r())),
  };
}

const reporter = (
  a: { create: (c: AdapterContext) => unknown },
  options: Record<string, unknown>,
  secrets: Record<string, string>,
) =>
  a.create({
    options,
    secrets: { get: (k: string) => secrets[k] },
    log: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
  } as unknown as AdapterContext) as Reporter;

test('Kiwi TCMS: logs in, creates a run in the plan and build, sets each execution status', async () => {
  const kiwi = await server((_req, body) => {
    const { id, method } = JSON.parse(body) as { id: number; method: string };
    const results: Record<string, unknown> = {
      'Auth.login': 'sess',
      'TestExecutionStatus.filter': [
        { id: 4, name: 'PASSED' },
        { id: 5, name: 'FAILED' },
      ],
      'User.filter': [{ id: 3, username: 'qa' }],
      'TestRun.create': { id: 70 },
      'TestRun.add_case': [{ id: 700 + id }],
    };
    return {
      headers: (method === 'Auth.login' ? { 'set-cookie': 'sessionid=abc123; Path=/' } : {}) as Record<
        string,
        string
      >,
      body: JSON.stringify({ jsonrpc: '2.0', id, result: results[method] ?? null }),
    };
  });
  try {
    await reporter(
      kiwiTcmsReporter,
      { url: kiwi.url, planId: 3, buildId: 9 },
      { KIWI_USERNAME: 'qa', KIWI_PASSWORD: 'pw' },
    ).onRunEnd(
      run([
        { tc: 'TC-12', status: 'passed' },
        { tc: '13', status: 'failed' },
      ]),
    );
  } finally {
    await kiwi.close();
  }
  const calls = kiwi.seen.map((s) => JSON.parse(s.body) as { method: string; params: unknown[] });
  expect(calls.map((c) => c.method)).toEqual([
    'Auth.login',
    'TestExecutionStatus.filter',
    'User.filter',
    'TestRun.create',
    'TestRun.add_case',
    'TestExecution.update',
    'TestExecution.add_comment',
    'TestRun.add_case',
    'TestExecution.update',
    'TestExecution.add_comment',
  ]);
  expect(calls[3]!.params[0]).toMatchObject({ plan: 3, build: 9, manager: 3 });
  expect(calls[4]!.params).toEqual([70, 12]);
  expect(calls[5]!.params[1]).toEqual({ status: 4 });
  expect(calls[8]!.params[1]).toEqual({ status: 5 });
  expect(kiwi.seen[1]!.cookie).toBe('sessionid=abc123');
  expect(kiwi.seen[0]!.cookie).toBeUndefined();
});

test('TestLink: reports each mapped case by external id over XML-RPC; errors in a 200 fail', async () => {
  const ok =
    '<methodResponse><params><param><value><array><data><value><struct><member><name>status</name><value><boolean>1</boolean></value></member></struct></value></data></array></value></param></params></methodResponse>';
  const fault =
    '<methodResponse><params><param><value><array><data><value><struct><member><name>code</name><value><int>3030</int></value></member><member><name>message</name><value><string>Test Case not in plan</string></value></member></struct></value></data></array></value></param></params></methodResponse>';
  const tl = await server((_req, body) => ({ body: body.includes('SHOP-99') ? fault : ok }));
  try {
    const options = { url: tl.url, testPlanId: 5, buildName: 'b42' };
    await reporter(testlinkReporter, options, { TESTLINK_DEV_KEY: 'key' }).onRunEnd(
      run([
        { tc: 'SHOP-12', status: 'passed' },
        { tc: 'SHOP-13', status: 'skipped' },
      ]),
    );
    await expect(
      Promise.resolve(
        reporter(testlinkReporter, options, { TESTLINK_DEV_KEY: 'key' }).onRunEnd(
          run([{ tc: 'SHOP-99', status: 'failed' }]),
        ),
      ),
    ).rejects.toMatchObject({
      code: 'TM_REQUEST_FAILED',
      message: expect.stringContaining('Test Case not in plan'),
    });
  } finally {
    await tl.close();
  }
  expect(tl.seen[0]!.url).toBe('/lib/api/xmlrpc/v1/xmlrpc.php');
  expect(tl.seen[0]!.body).toContain('<methodName>tl.reportTCResult</methodName>');
  expect(tl.seen[0]!.body).toContain(
    '<name>testcaseexternalid</name><value><string>SHOP-12</string></value>',
  );
  expect(tl.seen[0]!.body).toContain('<name>status</name><value><string>p</string></value>');
  expect(tl.seen).toHaveLength(2); // the skipped case sends nothing
});

test('XML-RPC values are typed and escaped', () => {
  expect(xmlRpcCall('m', { a: 'x<y&z', n: 3, b: true })).toBe(
    '<?xml version="1.0"?><methodCall><methodName>m</methodName><params><param><value><struct><member><name>a</name><value><string>x&lt;y&amp;z</string></value></member><member><name>n</name><value><int>3</int></value></member><member><name>b</name><value><boolean>1</boolean></value></member></struct></value></param></params></methodCall>',
  );
});

test('Qase: creates a run, posts results in bulk and completes the run', async () => {
  const qase = await server((req) => ({
    body: JSON.stringify(
      req.url === '/v1/run/SHOP' ? { status: true, result: { id: 15 } } : { status: true },
    ),
  }));
  try {
    await reporter(qaseReporter, { url: qase.url, projectCode: 'SHOP' }, { QASE_API_TOKEN: 't0k' }).onRunEnd(
      run([
        { tc: '7', status: 'passed' },
        { tc: '8', status: 'timedOut' },
      ]),
    );
  } finally {
    await qase.close();
  }
  expect(qase.seen.map((s) => s.url)).toEqual([
    '/v1/run/SHOP',
    '/v1/result/SHOP/15/bulk',
    '/v1/run/SHOP/15/complete',
  ]);
  expect(qase.seen[0]!.token).toBe('t0k');
  expect(JSON.parse(qase.seen[0]!.body)).toMatchObject({ cases: [7, 8] });
  expect(JSON.parse(qase.seen[1]!.body)).toMatchObject({
    results: [
      { case_id: 7, status: 'passed', time_ms: 1200 },
      { case_id: 8, status: 'failed' },
    ],
  });
});
