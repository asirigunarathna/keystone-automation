import { expect, test } from '@playwright/test';
import { parseK6Summary, perfOptionsSchema, usesBrowser } from '../../../src/modules/perf';

// Core Web Vitals under load (#639): a k6 browser scenario reports LCP, INP and CLS at p75, judged
// against Google's "good" thresholds by default. The metrics below are k6 2.3.0's real export shape.
const browserRun = {
  metrics: {
    http_req_duration: { avg: 120, 'p(95)': 310, 'p(99)': 420 },
    http_req_failed: { value: 0.002 },
    http_reqs: { rate: 18.5, count: 370 },
    browser_web_vital_lcp: { avg: 62, 'p(75)': 1840, 'p(95)': 2100 },
    browser_web_vital_inp: { avg: 16, 'p(75)': 96, 'p(95)': 140 },
    browser_web_vital_cls: { avg: 0, 'p(75)': 0.04, 'p(95)': 0.06 },
    browser_web_vital_fcp: { avg: 62, 'p(75)': 900, 'p(95)': 1100 },
    browser_web_vital_ttfb: { avg: 8.1, 'p(75)': 9.3, 'p(95)': 10.3 },
  },
};

test('a browser run yields Web Vitals at p75 beside the HTTP figures', () => {
  expect(parseK6Summary(browserRun)).toEqual({
    p95: 310,
    p99: 420,
    avg: 120,
    errorRate: 0.002,
    rps: 18.5,
    requests: 370,
    thresholdsFailed: false,
    webVitals: { lcp: 1840, inp: 96, cls: 0.04, fcp: 900, ttfb: 9.3 },
  });
});

test('an HTTP-only run has no Web Vitals, and a run without interaction has no INP', () => {
  const http = { metrics: { http_req_duration: { 'p(95)': 200 }, http_reqs: { rate: 5, count: 50 } } };
  expect(parseK6Summary(http)).not.toHaveProperty('webVitals');
  const noInteraction = { metrics: { browser_web_vital_lcp: { 'p(75)': 1200 } } };
  expect(parseK6Summary(noInteraction).webVitals).toEqual({ lcp: 1200 });
});

test('a script that imports k6/browser needs the browser image; budgets default to "good" Web Vitals', () => {
  expect(usesBrowser("import { browser } from 'k6/browser';")).toBe(true);
  expect(usesBrowser('import http from "k6/http";')).toBe(false);
  const options = perfOptionsSchema.parse({});
  expect(options.browserImage).toBe('grafana/k6:2.3.0-with-browser');
  expect(options.budgets).toMatchObject({ lcp: 2500, inp: 200, cls: 0.1 });
});
