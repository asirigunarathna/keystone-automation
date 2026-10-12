import { FrameworkError, type CaseStatus, type RunResult, type StepResult } from '@core';

type CaseResult = RunResult['suites'][number]['cases'][number];

/**
 * Shared plumbing for test management adapters (#117): Keystone cases carry their test case id in
 * an @tc tag (traceability, #104); each adapter maps that id to the tool's own key and publishes
 * one result per tool case after the run. The tool is a mirror: Keystone's results stay the record.
 */
export interface ToolCase {
  /** The tool's case key: an Xray test key, a TestRail case id, an Azure test case id. */
  key: string;
  status: CaseStatus;
  durationMs: number;
  /** Plain-text account of the run: outcome, steps with expected and actual, the error's first line. */
  comment: string;
  /** The failure's first line, when the case did not pass. */
  error?: string;
  steps: StepResult[];
}

const SEVERITY: Record<CaseStatus, number> = {
  skipped: 0,
  passed: 1,
  interrupted: 2,
  timedOut: 3,
  failed: 4,
};

/** First line of a failure: enough to triage in the tool, never a stack trace. */
export const firstLine = (s: string | undefined) => (s ?? '').split('\n')[0]?.trim().slice(0, 500) ?? '';

function describeSteps(steps: StepResult[], depth = 0): string[] {
  return steps.flatMap((s) => [
    `${'  '.repeat(depth)}- ${s.status === 'passed' ? '✓' : s.status === 'skipped' ? '–' : '✗'} ${s.title}${
      s.expected ? ` (expected: ${s.expected}; actual: ${s.actual ?? firstLine(s.error?.message)})` : ''
    }`,
    ...describeSteps(s.steps, depth + 1),
  ]);
}

/**
 * Cases with a tool key, one entry per key: a case run on several projects (browsers, devices)
 * reports its worst outcome, so a failure on one device is never hidden by a pass on another.
 */
export function toolCases(
  run: RunResult,
  keyFor: (testCaseId: string) => string | undefined,
): { cases: ToolCase[]; unmapped: string[] } {
  const byKey = new Map<string, { results: CaseResult[]; projects: string[] }>();
  const unmapped = new Set<string>();
  for (const suite of run.suites)
    for (const c of suite.cases) {
      if (!c.testCaseId) continue;
      const key = keyFor(c.testCaseId);
      if (!key) {
        unmapped.add(c.testCaseId);
        continue;
      }
      const entry = byKey.get(key) ?? { results: [], projects: [] };
      entry.results.push(c);
      entry.projects.push(suite.layer ? `${suite.name} (${suite.layer})` : suite.name);
      byKey.set(key, entry);
    }
  const cases = [...byKey.entries()].map(([key, { results, projects }]) => {
    const [first, ...rest] = results as [CaseResult, ...CaseResult[]];
    const worst = rest.reduce((a, b) => (SEVERITY[b.status] > SEVERITY[a.status] ? b : a), first);
    const lines = [
      `Keystone ${run.client}/${run.env}: ${worst.status} on ${projects.join(', ')}`,
      ...(worst.error ? [`Error: ${firstLine(worst.error.message)}`] : []),
      ...describeSteps(worst.steps ?? []),
      ...(run.ci?.runUrl ? [`Run: ${run.ci.runUrl}`] : []),
    ];
    return {
      key,
      status: worst.status,
      durationMs: Math.max(...results.map((r) => r.durationMs)),
      comment: lines.join('\n'),
      ...(worst.error ? { error: firstLine(worst.error.message) } : {}),
      steps: worst.steps ?? [],
    };
  });
  return { cases, unmapped: [...unmapped].sort((a, b) => a.localeCompare(b, 'en')) };
}

/**
 * The tool key for a Keystone test case id: from options.ids when the team keeps its own ids,
 * otherwise the id itself when it already has the tool's shape (the tool owns the case).
 */
export function keyResolver(
  options: Readonly<Record<string, unknown>>,
  shape: RegExp,
): (testCaseId: string) => string | undefined {
  const ids = options.ids && typeof options.ids === 'object' ? (options.ids as Record<string, unknown>) : {};
  return (id) => {
    const mapped = ids[id];
    if (typeof mapped === 'string' || typeof mapped === 'number') return String(mapped);
    return shape.test(id) ? id : undefined;
  };
}

export function requireOption(
  adapter: string,
  options: Readonly<Record<string, unknown>>,
  name: string,
): string {
  const v = options[name];
  if ((typeof v === 'string' && v.trim()) || typeof v === 'number') return String(v);
  throw new FrameworkError(
    `Test management adapter "${adapter}" needs options.${name}`,
    'TM_INVALID_OPTIONS',
  );
}

export async function requireSecret(
  adapter: string,
  secrets: { get(key: string): string | undefined | Promise<string | undefined> },
  key: string,
): Promise<string> {
  const value = await secrets.get(key);
  if (!value)
    throw new FrameworkError(
      `Test management adapter "${adapter}" needs the secret ${key}`,
      'TM_AUTH_MISSING',
    );
  return value;
}

/** JSON over HTTPS with a bounded wait; errors carry the status and the tool's message, never credentials. */
export async function callTool<T>(
  adapter: string,
  method: 'GET' | 'POST' | 'PATCH',
  url: string,
  headers: Record<string, string>,
  body?: unknown,
  timeoutMs = 30_000,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new FrameworkError(
      `${adapter}: ${method} ${new URL(url).pathname} failed: ${e instanceof Error ? e.message : String(e)}`,
      'TM_REQUEST_FAILED',
    );
  }
  const text = await res.text();
  if (!res.ok)
    throw new FrameworkError(
      `${adapter}: ${method} ${new URL(url).pathname} answered ${res.status}: ${firstLine(text).slice(0, 200)}`,
      'TM_REQUEST_FAILED',
    );
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Tools are reached over TLS only, except a stand-in on this machine (tests, local servers). */
export function toolUrl(adapter: string, raw: string): string {
  const url = new URL(raw);
  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
  )
    throw new FrameworkError(`Test management adapter "${adapter}" talks https only`, 'TM_INVALID_OPTIONS');
  return url.href.replace(/\/$/, '');
}
