import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { FrameworkError } from '@core';
import type { TraceLink } from './trace';
import { runK6, type K6Summary } from './k6';

const run = promisify(execFile);

/**
 * Performance parity (#498, ADR 0019, TPE-4): every recognised load tool runs under the same
 * workload profile (virtual users, duration) and SLA profile (budgets), in a pinned container
 * (ADR 0010, nothing installed on the host), and its results are normalised to one summary.
 */
export const LOAD_TOOLS = ['k6', 'jmeter', 'gatling', 'locust', 'artillery'] as const;
export type LoadTool = (typeof LOAD_TOOLS)[number];

/** Pinned images; Gatling runs the client's Maven project, as Gatling teams do. */
export const LOAD_IMAGES: Record<Exclude<LoadTool, 'k6'>, string> = {
  jmeter: 'alpine/jmeter:5.6.3',
  gatling: 'maven:3.9.9-eclipse-temurin-21',
  locust: 'locustio/locust:2.46.6',
  artillery: 'artilleryio/artillery:2.0.34',
};

/** Where each tool's script lives under clients/<client>/perf/, by name. */
export const LOAD_SCRIPTS: Record<LoadTool, (name: string) => string> = {
  k6: (n) => `${n}.js`,
  jmeter: (n) => `${n}.jmx`,
  locust: (n) => `${n}.py`,
  artillery: (n) => `${n}.yml`,
  gatling: (n) => `${n}/pom.xml`,
};

export type LoadSummary = Omit<K6Summary, 'thresholdsFailed'> & { thresholdsFailed?: boolean };

export interface LoadRun {
  tool: LoadTool;
  /** The script, plan, locustfile, Artillery file or Gatling project's pom.xml. */
  script: string;
  baseUrl: string;
  vus: number;
  duration: string;
  outDir: string;
  /** k6's image from the module options; the other tools use LOAD_IMAGES unless overridden. */
  image?: string;
  /** The web address, for k6 browser scenarios (WEB_URL in the script, #639). */
  webUrl?: string;
  /** Jaeger's UI base, for k6 scripts that use /keystone/trace.js (#639). */
  jaeger?: string;
}

const seconds = (d: string): number => {
  const n = Number(d.slice(0, -1));
  return d.endsWith('h') ? n * 3600 : d.endsWith('m') ? n * 60 : n;
};
const percentile = (sorted: readonly number[], p: number): number =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]! : 0;

/** JMeter results (JTL, CSV with header): every sample's elapsed time and success. */
export function parseJtl(csv: string): LoadSummary {
  const [header, ...rows] = csv.trim().split('\n');
  const cols = header!.split(',');
  const at = (name: string) => cols.indexOf(name);
  const [ts, elapsed, success] = [at('timeStamp'), at('elapsed'), at('success')];
  const samples = rows.map((r) => r.split(',')).filter((r) => r.length >= cols.length);
  const times = samples.map((r) => Number(r[elapsed])).sort((a, b) => a - b);
  const stamps = samples.map((r) => Number(r[ts]));
  const span = stamps.length > 1 ? (Math.max(...stamps) - Math.min(...stamps)) / 1000 : 0;
  const failed = samples.filter((r) => r[success] !== 'true').length;
  return {
    p95: percentile(times, 95),
    p99: percentile(times, 99),
    avg: times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0,
    errorRate: samples.length ? failed / samples.length : 0,
    rps: span > 0 ? samples.length / span : samples.length,
    requests: samples.length,
  };
}

/** Locust's <prefix>_stats.csv: the Aggregated row. */
export function parseLocustStats(csv: string): LoadSummary {
  const [header, ...rows] = csv.trim().split('\n');
  const cols = header!.split(',');
  const row = rows.map((r) => r.split(',')).find((r) => r[cols.indexOf('Name')] === 'Aggregated');
  if (!row) throw new FrameworkError('Locust wrote no Aggregated row', 'PERF_TOOL_FAILED');
  const v = (name: string) => Number(row[cols.indexOf(name)]);
  const requests = v('Request Count');
  return {
    p95: v('95%'),
    p99: v('99%'),
    avg: v('Average Response Time'),
    errorRate: requests ? v('Failure Count') / requests : 0,
    rps: v('Requests/s'),
    requests,
  };
}

/** Artillery's JSON report (-o): aggregate response-time summary, codes and errors. */
export function parseArtillery(json: string): LoadSummary {
  const a = JSON.parse(json).aggregate as {
    counters: Record<string, number>;
    rates: Record<string, number>;
    summaries: Record<string, { p95: number; p99: number; mean: number }>;
  };
  const requests = a.counters['http.requests'] ?? 0;
  // Errors as k6 counts them: responses with status 400 or above, plus requests that never answered.
  const failed = Object.entries(a.counters)
    .filter(([k]) => /^http\.codes\.[45]\d\d$/.test(k) || k.startsWith('errors.'))
    .reduce((sum, [, n]) => sum + n, 0);
  const t = a.summaries['http.response_time'] ?? { p95: 0, p99: 0, mean: 0 };
  return {
    p95: t.p95,
    p99: t.p99,
    avg: t.mean,
    errorRate: requests ? failed / requests : 0,
    rps: a.rates['http.request_rate'] ?? 0,
    requests,
  };
}

/** Gatling's js/stats.js: the global group's statistics (percentiles3 = 95th, percentiles4 = 99th). */
export function parseGatlingStats(js: string): LoadSummary {
  const start = js.indexOf('{', js.indexOf('\nstats:'));
  let depth = 0;
  let end = start;
  for (; end < js.length; end++) {
    if (js[end] === '{') depth++;
    else if (js[end] === '}' && --depth === 0) break;
  }
  const s = JSON.parse(js.slice(start, end + 1)) as Record<string, { total: string; ko?: string }>;
  const n = (k: string) => Number(s[k]?.total) || 0;
  const requests = n('numberOfRequests');
  const ko = Number(s.numberOfRequests?.ko) || 0;
  return {
    p95: n('percentiles3'),
    p99: n('percentiles4'),
    avg: n('meanResponseTime'),
    errorRate: requests ? ko / requests : 0,
    rps: n('meanNumberOfRequestsPerSecond'),
    requests,
  };
}

/** The command each tool runs in its container, with the workload applied the same way. */
export function loadCommand(r: LoadRun): { args: string[]; result: string } {
  const base = r.baseUrl.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/])/, '//host.docker.internal');
  const dir = path.dirname(r.script);
  const file = path.basename(r.script);
  const secs = seconds(r.duration);
  const common = ['run', '--rm', '--add-host=host.docker.internal:host-gateway'];
  const out = (f: string) => path.join(r.outDir, f);
  switch (r.tool) {
    case 'jmeter': {
      const u = new URL(base);
      return {
        args: [
          ...common,
          '-v',
          `${dir}:/plan:ro`,
          '-v',
          `${r.outDir}:/out`,
          r.image ?? LOAD_IMAGES.jmeter,
          '-n',
          '-t',
          `/plan/${file}`,
          '-l',
          '/out/results.jtl',
          `-Jthreads=${r.vus}`,
          `-Jduration=${secs}`,
          '-Jrampup=1',
          `-Jprotocol=${u.protocol.replace(':', '')}`,
          `-Jhost=${u.hostname}`,
          `-Jport=${u.port || (u.protocol === 'https:' ? '443' : '80')}`,
          `-JbasePath=${u.pathname.replace(/\/$/, '')}`,
          `-JbaseUrl=${base}`,
        ],
        result: out('results.jtl'),
      };
    }
    case 'locust':
      return {
        args: [
          ...common,
          '-v',
          `${dir}:/mnt/locust:ro`,
          '-v',
          `${r.outDir}:/out`,
          r.image ?? LOAD_IMAGES.locust,
          '-f',
          `/mnt/locust/${file}`,
          '--headless',
          '-u',
          String(r.vus),
          '-r',
          String(r.vus),
          '-t',
          r.duration,
          '--host',
          base,
          '--csv',
          '/out/locust',
          '--only-summary',
        ],
        result: out('locust_stats.csv'),
      };
    case 'artillery':
      return {
        args: [
          ...common,
          '-v',
          `${dir}:/scripts:ro`,
          '-v',
          `${r.outDir}:/out`,
          r.image ?? LOAD_IMAGES.artillery,
          'run',
          '--target',
          base,
          // Artillery's model is arrivals per second: the workload's users arrive each second, capped.
          '--overrides',
          JSON.stringify({ config: { phases: [{ duration: secs, arrivalRate: r.vus, maxVusers: r.vus }] } }),
          '-o',
          '/out/artillery.json',
          `/scripts/${file}`,
        ],
        result: out('artillery.json'),
      };
    case 'gatling':
      return {
        args: [
          ...common,
          '-v',
          `${dir}:/work`,
          '-v',
          'keystone-gatling-m2:/root/.m2',
          '-w',
          '/work',
          r.image ?? LOAD_IMAGES.gatling,
          'mvn',
          '-q',
          '-B',
          'gatling:test',
          `-Dusers=${r.vus}`,
          `-Dduration=${secs}`,
          `-DbaseUrl=${base}`,
        ],
        result: path.join(dir, 'target/gatling'),
      };
    default:
      throw new FrameworkError(`No container command for ${r.tool}`, 'PERF_TOOL_UNKNOWN');
  }
}

/** Gatling's latest report: target/gatling/<run>/js/stats.js, named in lastRun.txt. */
const gatlingStats = (reports: string): string => {
  const last = fs.readFileSync(path.join(reports, 'lastRun.txt'), 'utf8').trim().split('\n').at(-1)!;
  return path.join(reports, last, 'js/stats.js');
};

const PARSE: Record<Exclude<LoadTool, 'k6'>, (text: string) => LoadSummary> = {
  jmeter: parseJtl,
  locust: parseLocustStats,
  artillery: parseArtillery,
  gatling: parseGatlingStats,
};

/** Runs one tool under the workload and returns its normalised summary. */
export async function runLoad(
  r: LoadRun,
): Promise<{ summary: LoadSummary; executor: string; file: string; traces?: TraceLink[] }> {
  if (r.tool === 'k6') return runK6({ ...r, image: r.image ?? 'grafana/k6:2.3.0' });
  fs.mkdirSync(r.outDir, { recursive: true });
  const cli = process.env.CONTAINER_CLI ?? 'docker';
  const { args, result } = loadCommand(r);
  try {
    await run(cli, args, { maxBuffer: 20 * 1024 * 1024 });
  } catch (error) {
    const e = error as { code?: number | string; stderr?: string; stdout?: string };
    if (e.code === 'ENOENT')
      throw new FrameworkError(
        `No "${cli}" CLI: ${r.tool} runs in a container runtime (docs/execution.md)`,
        'PERF_NO_RUNNER',
      );
    // Locust, Gatling and others exit non-zero when requests fail or assertions break: that is a
    // result, judged by the SLA below, as long as the tool wrote its results.
    if (!fs.existsSync(result))
      throw new FrameworkError(
        `${r.tool} failed (${e.code}): ${String(e.stderr || e.stdout || '')
          .trim()
          .split('\n')
          .slice(-3)
          .join(' | ')}`,
        'PERF_TOOL_FAILED',
      );
  }
  const file = r.tool === 'gatling' ? gatlingStats(result) : result;
  if (!fs.existsSync(file)) throw new FrameworkError(`${r.tool} wrote no results`, 'PERF_TOOL_FAILED');
  return {
    summary: PARSE[r.tool](fs.readFileSync(file, 'utf8')),
    executor: `${cli} ${r.image ?? LOAD_IMAGES[r.tool]}`,
    file,
  };
}
