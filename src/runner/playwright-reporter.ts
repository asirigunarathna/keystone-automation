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

function toSteps(steps: TestStep[]): StepResult[] {
  return steps
    .filter((s) => s.category === 'test.step')
    .map((s) => ({
      title: s.title,
      status: s.error ? 'failed' : 'passed',
      durationMs: Math.max(0, s.duration),
      error: toError(s.error),
      steps: toSteps(s.steps),
    }));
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

function toCase(test: TestCase, result: TestResult): CaseResult {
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
    status: result.status,
    durationMs: Math.max(0, result.duration),
    retries: result.retry,
    error: toError(result.error),
    steps: toSteps(result.steps),
    metrics,
    artifacts,
  };
}

/** Only the last attempt of a test is recorded; earlier attempts show up as `retries`. */
const isFinalAttempt = (test: TestCase, result: TestResult): boolean =>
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
