import { expect, test } from '@playwright/test';
import { perfModule, perfOptionsSchema, runK6 } from '../../../src/modules/perf';

test('perf module is experimental and defaults to cheap smoke load (#24, ADR 0012)', () => {
  expect(perfModule).toMatchObject({ name: 'perf', status: 'experimental' });
  const options = perfOptionsSchema.parse({});
  expect(options.image).toMatch(/^grafana\/k6:\d+\.\d+\.\d+$/); // pinned, never latest
  expect(options.profiles.smoke).toEqual({ vus: 2, duration: '10s', warmup: '5s' }); // unmeasured warm-up (#615)
  // Web Vitals budgets join the HTTP ones; they only judge browser scenarios (#639).
  expect(options.budgets).toEqual({ p95: 800, errorRate: 0.01, lcp: 2500, inp: 200, cls: 0.1 });
  expect(() => perfOptionsSchema.parse({ profiles: { burst: { vus: 0, duration: '1m' } } })).toThrow();
});

const restore = (key: string, value: string | undefined) =>
  value === undefined ? delete process.env[key] : (process.env[key] = value);

test('without k6 or a container runtime the run fails clearly, never silently', async ({}, testInfo) => {
  const previous = process.env.CONTAINER_CLI;
  const path = process.env.PATH;
  process.env.CONTAINER_CLI = 'keystone-no-such-runtime';
  process.env.PATH = testInfo.outputPath('no-tools'); // a machine without k6 on its PATH
  try {
    await expect(
      runK6({
        script: '/nowhere/x.js',
        baseUrl: 'http://localhost:1',
        vus: 1,
        duration: '1s',
        outDir: testInfo.outputPath('k6'),
        image: 'grafana/k6:2.3.0',
      }),
    ).rejects.toThrow(/No k6 binary and no "keystone-no-such-runtime" CLI/);
  } finally {
    restore('CONTAINER_CLI', previous);
    restore('PATH', path);
  }
});
