import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { FrameworkError } from '@core';

const run = promisify(execFile);

export interface K6Run {
  script: string;
  baseUrl: string;
  vus: number;
  duration: string;
  outDir: string;
  image: string;
  /** The web address a browser scenario opens (WEB_URL in the script, #639). */
  webUrl?: string;
}

/** Core Web Vitals at p75 (Google's threshold percentile), from a k6 browser scenario. */
export interface WebVitals {
  lcp?: number;
  inp?: number;
  cls?: number;
  fcp?: number;
  ttfb?: number;
}

export interface K6Summary {
  p95: number;
  p99: number;
  avg: number;
  errorRate: number;
  rps: number;
  requests: number;
  /** k6's own thresholds (in the script) were crossed. */
  thresholdsFailed: boolean;
  /** Present when the script drives a browser (k6/browser). */
  webVitals?: WebVitals;
}

/** Whether a k6 script drives a browser, so it needs the browser image (#639). */
export const usesBrowser = (scriptText: string): boolean => /from\s+['"]k6\/browser['"]/.test(scriptText);

/** A k6 --summary-export document as Keystone's summary: HTTP figures and, for browser runs, Web Vitals at p75. */
export function parseK6Summary(
  doc: { metrics: Record<string, Record<string, number>> },
  thresholdsFailed = false,
): K6Summary {
  const m = doc.metrics;
  const duration = m.http_req_duration ?? {};
  const vital = (name: string) => m[`browser_web_vital_${name}`]?.['p(75)'];
  const webVitals: WebVitals = {
    lcp: vital('lcp'),
    inp: vital('inp'),
    cls: vital('cls'),
    fcp: vital('fcp'),
    ttfb: vital('ttfb'),
  };
  const measured = Object.values(webVitals).some((v) => v !== undefined);
  return {
    p95: duration['p(95)'] ?? 0,
    p99: duration['p(99)'] ?? 0,
    avg: duration.avg ?? 0,
    errorRate: m.http_req_failed?.value ?? 0,
    rps: m.http_reqs?.rate ?? 0,
    requests: m.http_reqs?.count ?? 0,
    thresholdsFailed,
    ...(measured ? { webVitals } : {}),
  };
}

// Containers by default (ADR 0010, #498): a local k6 binary only when PERF_EXECUTOR=local asks for it.
const hasLocalK6 = async () =>
  process.env.PERF_EXECUTOR === 'local' &&
  run('k6', ['version'])
    .then(() => true)
    .catch(() => false);

/**
 * Runs a k6 script in the pinned image on the container runtime, or a local k6 binary on request
 * (CONTAINER_CLI, default docker; ADR 0010). The container reaches services on the host through
 * host.docker.internal, so localhost base URLs keep working.
 */
export async function runK6(r: K6Run): Promise<{ summary: K6Summary; executor: string; file: string }> {
  fs.mkdirSync(r.outDir, { recursive: true });
  const local = await hasLocalK6();
  const summaryFile = path.join(r.outDir, 'k6-summary.json');
  // A browser script declares its own scenarios (load users beside a browser user); k6's --vus and
  // --duration would replace them, so the profile reaches it as VUS and DURATION instead (#639).
  // Read only to detect the browser import: an unreadable script fails later, in k6, with its own error.
  const browser = fs.existsSync(r.script) && usesBrowser(fs.readFileSync(r.script, 'utf8'));
  const common = [
    '--quiet',
    ...(browser ? [] : ['--vus', String(r.vus), '--duration', r.duration]),
    '--summary-trend-stats',
    'avg,p(75),p(95),p(99)',
  ];
  const vars = (rewrite: (u: string) => string) =>
    [
      `BASE_URL=${rewrite(r.baseUrl)}`,
      ...(r.webUrl ? [`WEB_URL=${rewrite(r.webUrl)}`] : []),
      ...(browser ? [`VUS=${r.vus}`, `DURATION=${r.duration}`] : []),
    ].flatMap((v) => ['-e', v]);
  let cmd: string;
  let args: string[];
  if (local) {
    cmd = 'k6';
    args = ['run', ...common, '--summary-export', summaryFile, ...vars((u) => u), r.script];
  } else {
    cmd = process.env.CONTAINER_CLI ?? 'docker';
    // The container reaches the host's services through host.docker.internal.
    const toHost = (u: string) => u.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/])/, '//host.docker.internal');
    args = [
      'run',
      '--rm',
      '--add-host=host.docker.internal:host-gateway',
      '-v',
      `${path.dirname(r.script)}:/scripts:ro`,
      '-v',
      `${r.outDir}:/out`,
      r.image,
      'run',
      ...common,
      '--summary-export',
      '/out/k6-summary.json',
      ...vars(toHost),
      `/scripts/${path.basename(r.script)}`,
    ];
  }
  let thresholdsFailed = false;
  try {
    await run(cmd, args, { maxBuffer: 10 * 1024 * 1024 });
  } catch (error) {
    const e = error as { code?: number | string; stderr?: string };
    // 99: thresholds crossed (a result, not a crash). ENOENT: no k6 and no container runtime.
    if (e.code === 99) thresholdsFailed = true;
    else if (e.code === 'ENOENT')
      throw new FrameworkError(
        `No k6 binary and no "${cmd}" CLI: install k6 or a container runtime (docs/execution.md)`,
        'PERF_NO_RUNNER',
      );
    else
      throw new FrameworkError(
        `k6 failed (${e.code}): ${String(e.stderr ?? '')
          .trim()
          .split('\n')
          .slice(-3)
          .join(' | ')}`,
        'PERF_K6_FAILED',
      );
  }
  if (!fs.existsSync(summaryFile)) throw new FrameworkError('k6 wrote no summary', 'PERF_K6_FAILED');
  return {
    executor: local ? 'local k6' : `${cmd} ${r.image}`,
    file: summaryFile,
    summary: parseK6Summary(JSON.parse(fs.readFileSync(summaryFile, 'utf8')), thresholdsFailed),
  };
}
