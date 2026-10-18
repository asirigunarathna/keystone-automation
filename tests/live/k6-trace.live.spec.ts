import path from 'node:path';
import { expect, test } from '@playwright/test';
import { runK6 } from '../../src/modules/perf';

/**
 * Live (#639): k6 drives the running Astronomy Shop with Keystone's trace context and every sampled
 * request is found in Jaeger, crossing the shop's services. Runs with KEYSTONE_LIVE=1 against
 * ASTRONOMY_URL (default http://localhost:8090, the catalogue's Astronomy Shop: npx keystone sut up).
 */
const base = (process.env.ASTRONOMY_URL ?? 'http://localhost:8090').replace(/\/$/, '');

test('requests under load open into their distributed traces in Jaeger', async ({}, testInfo) => {
  test.setTimeout(180_000);
  const { summary, traces } = await runK6({
    script: path.join(__dirname, '../modules/perf/fixtures/astronomy-traced.js'),
    baseUrl: base,
    vus: 2,
    duration: '10s',
    outDir: testInfo.outputPath('k6'),
    image: 'grafana/k6:2.3.0',
    jaeger: `${base}/jaeger/ui`,
  });
  expect(summary.errorRate).toBeLessThan(0.01);
  expect(traces.length).toBeGreaterThan(0);
  for (const t of traces) {
    expect(t.found, `${t.id} in Jaeger`).toBe(true);
    expect(t.services, t.url).toContain('frontend-proxy');
  }
  testInfo.annotations.push(
    ...traces.map((t) => ({ type: 'trace', description: `${t.url} · ${t.services.join(', ')}` })),
  );
});
