/**
 * Trace context for k6 (#639): k6 2.x removed its tracing module in favour of a library fetched from
 * the internet at run time, so Keystone ships its own pinned W3C helper. A script imports it from
 * /keystone/trace.js and wraps each request's params with traced(): every request carries a
 * traceparent, and the first virtual user logs a few trace ids. After the run Keystone looks those
 * traces up in Jaeger, so a slow request under load opens straight into its distributed trace.
 */

/** The helper the runner mounts at /keystone/trace.js (k6 JavaScript, no dependencies). */
export const K6_TRACE_HELPER = `// Keystone's W3C trace context for k6 (#639). Usage:
//   import { traced } from '/keystone/trace.js';
//   http.get(url, traced({ tags: { name: 'products' } }));
import crypto from 'k6/crypto';
import exec from 'k6/execution';

const SAMPLE = Number(__ENV.KEYSTONE_TRACE_SAMPLE || 5);
let logged = 0;

/** Request params with a sampled traceparent header; a few trace ids are logged for Keystone. */
export function traced(params = {}) {
  const traceId = crypto.hexEncode(crypto.randomBytes(16));
  const spanId = crypto.hexEncode(crypto.randomBytes(8));
  if (exec.vu.idInTest === 1 && logged < SAMPLE) {
    logged++;
    console.log('keystone-trace ' + traceId);
  }
  return { ...params, headers: { ...(params.headers || {}), traceparent: '00-' + traceId + '-' + spanId + '-01' } };
}
`;

/** Whether a script uses Keystone's trace helper, so the runner mounts it. */
export const usesTrace = (scriptText: string): boolean =>
  /from\s+['"]\/keystone\/trace\.js['"]/.test(scriptText);

/** Trace ids the helper logged, in order, without repeats. */
export const traceIdsFrom = (output: string): string[] => [
  ...new Set([...output.matchAll(/keystone-trace ([0-9a-f]{32})/g)].map((m) => m[1]!)),
];

export interface TraceLink {
  id: string;
  /** Jaeger knows the trace: the request crossed the instrumented services. */
  found: boolean;
  spans: number;
  services: string[];
  url: string;
}

interface JaegerTrace {
  spans?: unknown[];
  processes?: Record<string, { serviceName?: string }>;
}

/**
 * Looks each trace up in Jaeger's query API (jaeger: its UI base, e.g. http://localhost:8090/jaeger/ui).
 * Collectors batch spans, so a missing trace is retried briefly before it counts as not found.
 */
export async function linkTraces(
  ids: string[],
  jaeger: string,
  { attempts = 6, waitMs = 2000, fetcher = fetch } = {},
): Promise<TraceLink[]> {
  const base = jaeger.replace(/\/$/, '');
  const links: TraceLink[] = [];
  for (const id of ids) {
    let trace: JaegerTrace | undefined;
    for (let i = 0; i < attempts && !trace; i++) {
      try {
        const res = await fetcher(`${base}/api/traces/${id}`, { signal: AbortSignal.timeout(5000) });
        if (res.ok) trace = ((await res.json()) as { data?: JaegerTrace[] }).data?.[0];
      } catch {
        /* Jaeger not answering yet: retried */
      }
      if (!trace && i < attempts - 1) await new Promise((r) => setTimeout(r, waitMs));
    }
    links.push({
      id,
      found: Boolean(trace?.spans?.length),
      spans: trace?.spans?.length ?? 0,
      services: [...new Set(Object.values(trace?.processes ?? {}).map((p) => p.serviceName ?? '?'))].sort(
        (a, b) => a.localeCompare(b),
      ),
      url: `${base}/trace/${id}`,
    });
  }
  return links;
}
