import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  LOAD_IMAGES,
  loadCommand,
  parseArtillery,
  parseGatlingStats,
  parseJtl,
  parseLocustStats,
} from '../../../src/modules/perf';

// Performance parity (#498, TPE-4): each tool's own output, recorded from real runs in containers
// against Acme's orders API, normalises to one summary the SLA profile judges the same way.
const fixture = (f: string) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');

test('JMeter, Locust, Artillery and Gatling results normalise to the same summary', () => {
  // The recordings ran while the orders API answered 500 (ACME-2): every tool must see the errors.
  const jmeter = parseJtl(fixture('results.jtl'));
  expect(jmeter).toMatchObject({ requests: 10, errorRate: 1 });
  expect(jmeter.p95).toBeGreaterThan(0);
  expect(parseLocustStats(fixture('locust_stats.csv'))).toMatchObject({
    requests: 36,
    errorRate: 1,
    p95: 75,
    p99: 76,
  });
  expect(parseArtillery(fixture('artillery.json'))).toMatchObject({
    requests: 20,
    errorRate: 1,
    p95: 87.4,
    rps: 4,
  });
  expect(parseGatlingStats(fixture('gatling-stats.txt'))).toMatchObject({
    requests: 40,
    errorRate: 1,
    p95: 50,
    p99: 51,
    avg: 13,
    rps: 4,
  });
});

test('one workload profile drives every tool, in a pinned container, against the host', () => {
  const run = {
    script: '/c/perf/orders.x',
    baseUrl: 'http://localhost:8080',
    vus: 5,
    duration: '1m',
    outDir: '/o',
  };
  const jmeter = loadCommand({ ...run, tool: 'jmeter', script: '/c/perf/orders.jmx' }).args;
  expect(jmeter).toEqual(
    expect.arrayContaining([
      LOAD_IMAGES.jmeter,
      '-Jthreads=5',
      '-Jduration=60',
      '-Jhost=host.docker.internal',
      '-Jport=8080',
    ]),
  );
  const locust = loadCommand({ ...run, tool: 'locust', script: '/c/perf/orders.py' }).args;
  expect(locust.join(' ')).toContain('-u 5 -r 5 -t 1m --host http://host.docker.internal:8080');
  const artillery = loadCommand({ ...run, tool: 'artillery', script: '/c/perf/orders.yml' }).args;
  expect(JSON.parse(artillery[artillery.indexOf('--overrides') + 1]!)).toEqual({
    config: { phases: [{ duration: 60, arrivalRate: 5, maxVusers: 5 }] },
  });
  const gatling = loadCommand({ ...run, tool: 'gatling', script: '/c/perf/orders/pom.xml' }).args;
  expect(gatling).toEqual(expect.arrayContaining(['mvn', 'gatling:test', '-Dusers=5', '-Dduration=60']));
  // Every tool runs in a disposable container; nothing is installed on the host (ADR 0010).
  for (const args of [jmeter, locust, artillery, gatling]) expect(args.slice(0, 2)).toEqual(['run', '--rm']);
});
