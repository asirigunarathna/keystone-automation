import { expect, test } from '@playwright/test';
import {
  createRun,
  FrameworkError,
  isOverBudget,
  runResultSchema,
  summarize,
  type CaseResult,
  type Reporter,
  type RunResult,
} from '../../src/core';

const config = { client: 'demo', env: 'dev' };
const suite = { id: 'api:posts', name: 'posts.spec.ts', module: 'api' };
const passed: CaseResult = { id: 'c1', title: 'lists posts', status: 'passed', durationMs: 12 };

function clock() {
  let t = Date.parse('2026-10-07T10:00:00.000Z');
  return () => new Date((t += 1000));
}

test.describe('run lifecycle', () => {
  test('produces a valid results model and drives reporters in order', async () => {
    const calls: string[] = [];
    const reporter: Reporter = {
      onRunStart: () => void calls.push('start'),
      onCaseEnd: (_s, c) => void calls.push(`case:${c.id}`),
      onRunEnd: (r) => void calls.push(`end:${r.status}`),
    };
    const run = createRun({
      config,
      id: 'run-1',
      now: clock(),
      adapters: {
        reporters: [{ name: 'r', port: reporter }],
        ci: [
          { name: 'other', port: { detect: () => undefined } },
          { name: 'gha', port: { detect: () => ({ system: 'github-actions', branch: 'main' }) } },
        ],
      },
    });
    const info = await run.start();
    expect(info.ci?.system).toBe('github-actions');
    await run.recordCase(suite, passed);
    await run.recordCase(suite, { id: 'c2', title: 'flaky', status: 'passed', durationMs: 5, retries: 1 });
    const result = await run.finish();

    expect(calls).toEqual(['start', 'case:c1', 'case:c2', 'end:passed']);
    expect(runResultSchema.safeParse(result).success).toBe(true);
    expect(result).toMatchObject({ id: 'run-1', client: 'demo', status: 'passed', durationMs: 1000 });
    expect(result.suites).toHaveLength(1);
    expect(result.suites[0]?.cases[0]).toMatchObject({ tags: [], steps: [], metrics: [], artifacts: [] });
    expect(summarize(result)).toMatchObject({ total: 2, passed: 1, flaky: 1, failed: 0 });
  });

  test('derives a failed run from failed cases; runner status wins for interruptions', async () => {
    const failing = createRun({ config });
    await failing.start();
    await failing.recordCase(suite, { ...passed, status: 'failed', error: { message: 'boom' } });
    expect((await failing.finish('passed')).status).toBe('failed');

    const interrupted = createRun({ config });
    await interrupted.start();
    await interrupted.recordCase(suite, { ...passed, status: 'failed' });
    expect((await interrupted.finish('interrupted')).status).toBe('interrupted');
  });

  test('enforces phase order', async () => {
    const run = createRun({ config });
    await expect(run.recordCase(suite, passed)).rejects.toMatchObject({ code: 'RUN_INVALID_PHASE' });
    await run.start();
    await expect(run.start()).rejects.toBeInstanceOf(FrameworkError);
    await run.finish();
    expect(run.currentPhase).toBe('finished');
    await expect(run.finish()).rejects.toMatchObject({ code: 'RUN_INVALID_PHASE' });
  });

  test('isolates adapter failures as diagnostics', async () => {
    let notified: RunResult | undefined;
    const run = createRun({
      config,
      adapters: {
        reporters: [{ name: 'broken', port: { onRunEnd: () => Promise.reject(new Error('disk full')) } }],
        notifiers: [{ name: 'chat', port: { notify: (_s, r) => void (notified = r) } }],
      },
    });
    await run.start();
    await run.recordCase(suite, passed);
    const result = await run.finish();
    expect(result.status).toBe('passed');
    expect(notified).toBeDefined();
    expect(result.diagnostics).toEqual([{ source: 'broken', code: 'ADAPTER_FAILED', message: 'disk full' }]);
  });

  test('publishes artifacts through the artifact store', async () => {
    const run = createRun({
      config,
      adapters: { artifactStores: [{ name: 's3', port: { put: async (a) => `s3://bucket/${a.name}` } }] },
    });
    await run.start();
    await run.recordCase(suite, {
      ...passed,
      artifacts: [{ kind: 'trace', name: 'trace', path: '/tmp/trace.zip' }],
    });
    const result = await run.finish();
    expect(result.suites[0]?.cases[0]?.artifacts[0]?.uri).toBe('s3://bucket/trace');
  });

  test('flags metrics outside their budget', () => {
    expect(isOverBudget({ name: 'lcp', value: 2600, unit: 'ms', budget: { max: 2500 } })).toBe(true);
    expect(isOverBudget({ name: 'lcp', value: 1800, unit: 'ms', budget: { max: 2500 } })).toBe(false);
    expect(isOverBudget({ name: 'rps', value: 80, unit: 'req/s', budget: { min: 100 } })).toBe(true);
  });
});
