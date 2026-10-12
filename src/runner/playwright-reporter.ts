/**
 * Bridges Playwright into the core run lifecycle: every test result becomes a results-model case
 * and flows to the adapters the client config enables. This is the only file that knows both the
 * runner and the adapters; swapping the runner means replacing this bridge, not the core.
 */
import path from 'node:path';
import type {
  FullResult,
  Reporter as PlaywrightReporter,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';
import {
  loadConfig,
  METRIC_CONTENT_TYPE,
  openRun,
  PROJECT_ROOT,
  type Artifact,
  type ArtifactKind,
  type CaseResult,
  type ErrorInfo,
  type Metric,
  type Run,
  type RunStatus,
  type StepResult,
  type SuiteRef,
} from '../core';
import '../adapters';
import { STEP_EXPECTED } from './steps';

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g;
const KNOWN_KINDS: Partial<Record<string, ArtifactKind>> = {
  trace: 'trace',
  screenshot: 'screenshot',
  video: 'video',
  dom: 'dom',
};

const toError = (error: TestResult['error']): ErrorInfo | undefined =>
  error && {
    message: (error.message ?? error.value ?? 'Unknown error').replace(ANSI, ''),
    stack: error.stack?.replace(ANSI, ''),
  };

const firstLine = (text: string) =>
  text
    .replace(ANSI, '')
    .split('\n')
    .find((l) => l.trim()) ?? text;

function toSteps(steps: TestStep[], expected: Map<string, string>): StepResult[] {
  return steps
    .filter((s) => s.category === 'test.step')
    .map((s) => {
      const exp = expected.get(s.title);
      const error = toError(s.error);
      return {
        title: s.title,
        status: s.error ? 'failed' : 'passed',
        durationMs: Math.max(0, s.duration),
        error,
        expected: exp,
        actual: error ? firstLine(error.message) : exp ? 'as expected' : undefined,
        steps: toSteps(s.steps, expected),
      };
    });
}

/** Expected results declared with step(title, expected, body), by step title. */
function expectedByStep(test: TestCase): Map<string, string> {
  const map = new Map<string, string>();
  for (const a of test.annotations.filter((x) => x.type === STEP_EXPECTED && x.description)) {
    const { title, expected } = JSON.parse(a.description!) as { title: string; expected: string };
    map.set(title, expected);
  }
  return map;
}

function suiteOf(test: TestCase): SuiteRef {
  const project = test.parent.project();
  const file = path.relative(PROJECT_ROOT, test.location.file).split(path.sep).join('/');
  const metadata = (project?.metadata ?? {}) as { module?: string; layer?: string };
  return {
    id: `${project?.name ?? 'default'}:${file}`,
    name: file,
    module: metadata.module ?? project?.name ?? 'unknown',
    layer: metadata.layer,
  };
}

/** One Playwright result as a results-model case (exported for the conformance suite, #495). */
export function toCase(test: TestCase, result: TestResult): CaseResult {
  const metrics: Metric[] = [];
  const artifacts: Artifact[] = [];
  for (const a of result.attachments) {
    if (a.contentType === METRIC_CONTENT_TYPE && a.body) {
      metrics.push(JSON.parse(a.body.toString()) as Metric);
    } else if (a.path) {
      artifacts.push({
        kind: KNOWN_KINDS[a.name] ?? 'attachment',
        name: a.name,
        contentType: a.contentType,
        path: a.path,
      });
    }
  }
  return {
    id: test.id,
    title: test.titlePath().slice(3).join(' › ') || test.title,
    tags: test.tags,
    testCaseId: test.tags.find((t) => t.startsWith('@tc:'))?.slice(4),
    requirements: test.tags.filter((t) => t.startsWith('@req:')).map((t) => t.slice(5)),
    status: result.status,
    durationMs: Math.max(0, result.duration),
    retries: result.retry,
    error: toError(result.error),
    steps: toSteps(result.steps, expectedByStep(test)),
    metrics,
    artifacts,
  };
}

/** Only the last attempt of a test is recorded; earlier attempts show up as `retries`. */
export const isFinalAttempt = (test: TestCase, result: TestResult): boolean =>
  result.status === 'skipped' || result.status === test.expectedStatus || result.retry >= test.retries;

const RUN_STATUS: Record<FullResult['status'], RunStatus> = {
  passed: 'passed',
  failed: 'failed',
  timedout: 'timedOut',
  interrupted: 'interrupted',
};

export default class KeystoneReporter implements PlaywrightReporter {
  private run?: Run;
  private queue: Promise<unknown> = Promise.resolve();

  onBegin(): void {
    const run = openRun(loadConfig());
    this.run = run;
    this.queue = run.start();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const run = this.run;
    if (!run || !isFinalAttempt(test, result)) return;
    // Internal projects (the phase marker, #585) order the run; they are not the client's cases.
    if ((test.parent.project()?.metadata as { internal?: boolean } | undefined)?.internal) return;
    this.queue = this.queue.then(() => run.recordCase(suiteOf(test), toCase(test, result)));
  }

  async onEnd(result: FullResult): Promise<void> {
    if (!this.run) return;
    await this.queue;
    await this.run.finish(RUN_STATUS[result.status]);
  }

  printsToStdio(): boolean {
    return false;
  }
}
