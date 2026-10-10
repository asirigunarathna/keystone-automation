import { expect, test } from '@playwright/test';
import type { AdapterContext, Reporter, RunResult } from '../../src/core';
import { kiwiTcmsReporter } from '../../src/adapters';

/**
 * Live check of the Kiwi TCMS reporter (#117) against a real Kiwi (compose/kiwi-tcms.yaml), run by
 * the tm-live workflow with KEYSTONE_LIVE=1: seeds a product, plan, build and two cases, reports a
 * Keystone run, then reads the executions back from Kiwi.
 */
const url = process.env.KIWI_URL ?? 'https://localhost:8443';
const credentials = {
  KIWI_USERNAME: process.env.KIWI_USERNAME ?? '',
  KIWI_PASSWORD: process.env.KIWI_PASSWORD ?? '',
};

function rpc() {
  let cookie = '';
  let id = 0;
  return async <T>(method: string, params: unknown[]): Promise<T> => {
    const res = await fetch(`${url}/json-rpc/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
    });
    cookie = res.headers.get('set-cookie')?.match(/sessionid=[^;]+/)?.[0] ?? cookie;
    const body = (await res.json()) as { result: T; error?: { message: string } };
    if (body.error) throw new Error(`${method}: ${body.error.message}`);
    return body.result;
  };
}

test('a Keystone run appears in Kiwi TCMS against its cases', async () => {
  const call = rpc();
  await call('Auth.login', [credentials.KIWI_USERNAME, credentials.KIWI_PASSWORD]);
  const tag = Date.now().toString(36);
  const classification = await call<{ id: number }>('Classification.create', [{ name: `Keystone ${tag}` }]);
  const product = await call<{ id: number }>('Product.create', [
    { name: `Keystone ${tag}`, description: 'live check', classification: classification.id },
  ]);
  const version = await call<{ id: number }>('Version.create', [{ product: product.id, value: '1.0' }]);
  const build = await call<{ id: number }>('Build.create', [{ name: `b-${tag}`, version: version.id }]);
  const [type] = await call<{ id: number }[]>('PlanType.filter', [{}]);
  const plan = await call<{ id: number }>('TestPlan.create', [
    {
      name: `Plan ${tag}`,
      product: product.id,
      product_version: version.id,
      type: type!.id,
      text: 'live',
      is_active: true,
    },
  ]);
  const category = await call<{ id: number }>('Category.create', [
    { name: `cat-${tag}`, product: product.id },
  ]);
  const [priority] = await call<{ id: number }[]>('Priority.filter', [{}]);
  const [confirmed] = await call<{ id: number }[]>('TestCaseStatus.filter', [{ name: 'CONFIRMED' }]);
  const cases = [];
  for (const summary of ['signs in', 'pays']) {
    const c = await call<{ id: number }>('TestCase.create', [
      {
        summary,
        product: product.id,
        category: category.id,
        priority: priority!.id,
        case_status: confirmed!.id,
        text: '',
      },
    ]);
    await call('TestPlan.add_case', [plan.id, c.id]);
    cases.push(c.id);
  }
  const run = {
    schemaVersion: '1.1.0',
    coreVersion: 'live',
    id: `live-${tag}`,
    client: 'keystone',
    env: 'live',
    status: 'failed',
    startedAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs: 1,
    modules: [],
    diagnostics: [],
    suites: [
      {
        id: 's',
        name: 'live',
        module: 'api',
        cases: [
          {
            id: 'a',
            title: 'signs in',
            tags: [],
            testCaseId: `TC-${cases[0]}`,
            requirements: [],
            status: 'passed',
            durationMs: 1,
            retries: 0,
            steps: [],
            metrics: [],
            artifacts: [],
          },
          {
            id: 'b',
            title: 'pays',
            tags: [],
            testCaseId: `TC-${cases[1]}`,
            requirements: [],
            status: 'failed',
            durationMs: 1,
            retries: 0,
            error: { message: 'expected Paid' },
            steps: [],
            metrics: [],
            artifacts: [],
          },
        ],
      },
    ],
  } as unknown as RunResult;
  const reporter = kiwiTcmsReporter.create({
    options: { url, planId: plan.id, buildId: build.id },
    secrets: { get: (k: string) => credentials[k as keyof typeof credentials] },
    log: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
  } as unknown as AdapterContext) as Reporter;
  await reporter.onRunEnd(run);

  const [created] = await call<{ id: number }[]>('TestRun.filter', [{ plan: plan.id }]);
  const executions = await call<{ case: number; status: number }[]>('TestExecution.filter', [
    { run: created!.id },
  ]);
  const statuses = await call<{ id: number; name: string }[]>('TestExecutionStatus.filter', [{}]);
  const name = (id: number) => statuses.find((s) => s.id === id)?.name;
  expect(Object.fromEntries(executions.map((e) => [e.case, name(e.status)]))).toEqual({
    [cases[0]!]: 'PASSED',
    [cases[1]!]: 'FAILED',
  });
});
