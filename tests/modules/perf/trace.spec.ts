import { expect, test } from '@playwright/test';
import { K6_TRACE_HELPER, linkTraces, traceIdsFrom, usesTrace } from '../../../src/modules/perf';

/**
 * A Jaeger query API stand-in: per trace id, the replies in order (then 404). 2222 appears on the second
 * look, as when the collector is still batching.
 */
function fakeJaeger() {
  const found = (spans: number, services: string[]) =>
    JSON.stringify({
      data: [
        {
          spans: Array.from({ length: spans }, () => ({})),
          processes: Object.fromEntries(services.map((n, i) => [`p${i}`, { serviceName: n }])),
        },
      ],
    });
  const replies: Record<string, (string | null)[]> = {
    '1111': [found(3, ['frontend', 'checkout'])],
    '2222': [null, found(1, ['frontend-proxy'])],
  };
  const seen: string[] = [];
  const fetcher = (async (url: string) => {
    seen.push(url);
    const body = replies[url.split('/').pop()!]?.shift() ?? null;
    return body === null ? new Response('{"data":[]}', { status: 404 }) : new Response(body);
  }) as typeof fetch;
  return { fetcher, seen };
}

test.describe('k6 trace context (#639)', () => {
  test('a script using the helper is recognised, and logged trace ids are read once each', () => {
    expect(usesTrace(`import { traced } from '/keystone/trace.js';`)).toBe(true);
    expect(usesTrace(`import http from 'k6/http';`)).toBe(false);
    const id = 'a'.repeat(32);
    const out = `time=... msg="keystone-trace ${id}"\nkeystone-trace ${'b'.repeat(32)}\nkeystone-trace ${id}\nkeystone-trace short`;
    expect(traceIdsFrom(out)).toEqual([id, 'b'.repeat(32)]);
    // The helper adds a W3C traceparent (version 00, 32-hex trace, 16-hex span, sampled).
    expect(K6_TRACE_HELPER).toContain("traceparent: '00-' + traceId + '-' + spanId + '-01'");
  });

  test('traces are looked up in Jaeger, retried while the collector batches, and missing ones say so', async () => {
    const { fetcher, seen } = fakeJaeger();
    const links = await linkTraces(['1111', '2222', '3333'], 'http://j/jaeger/ui/', {
      attempts: 3,
      waitMs: 1,
      fetcher,
    });
    expect(links).toEqual([
      {
        id: '1111',
        found: true,
        spans: 3,
        services: ['checkout', 'frontend'],
        url: 'http://j/jaeger/ui/trace/1111',
      },
      {
        id: '2222',
        found: true,
        spans: 1,
        services: ['frontend-proxy'],
        url: 'http://j/jaeger/ui/trace/2222',
      },
      { id: '3333', found: false, spans: 0, services: [], url: 'http://j/jaeger/ui/trace/3333' },
    ]);
    expect(seen.filter((u) => u.endsWith('/3333'))).toHaveLength(3);
  });
});
