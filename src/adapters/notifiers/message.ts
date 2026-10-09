import type { RunResult, RunSummary } from '@core';

/** One short message for people: outcome, counts, top failures, link. Same text for every channel. */
export function runMessage(summary: RunSummary, run: RunResult, maxFailures = 5) {
  const failed = run.suites.flatMap((s) =>
    s.cases.filter((c) => c.status === 'failed' || c.status === 'timedOut'),
  );
  const minutes = Math.max(1, Math.round(summary.durationMs / 60_000));
  return {
    title: `Keystone ${run.client}/${run.env}: ${summary.status.toUpperCase()}`,
    counts: `${summary.passed} passed · ${summary.failed} failed · ${summary.flaky} flaky · ${summary.skipped} skipped (${minutes} min)`,
    failures: failed.slice(0, maxFailures).map((c) => c.title),
    more: Math.max(0, failed.length - maxFailures),
    url: run.ci?.runUrl,
  };
}

/** Notify only when people need to act, unless the client asks for every run (noise is waste). */
export const shouldNotify = (summary: RunSummary, options: Readonly<Record<string, unknown>>) =>
  options.onlyOnFailure === false || summary.status !== 'passed' || summary.flaky > 0;

export async function postJson(url: string, body: unknown): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`webhook answered ${res.status}`);
}
