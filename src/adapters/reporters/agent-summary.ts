import fs from 'node:fs';
import path from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { loadConfig, PROJECT_ROOT } from '@core';

interface Failure {
  title: string;
  project: string;
  location: string;
  error: string;
  trace?: string;
}

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g;

/**
 * Writes reports/summary.json and reports/summary.md: counts plus the first N failures with
 * truncated errors. Agents, chat notifiers and CI comments read this instead of the HTML
 * report, JUnit XML or traces, which keeps their input to a few hundred tokens per run.
 */
export default class AgentSummaryReporter implements Reporter {
  private readonly limits = loadConfig().sustainability.agentSummary;
  private readonly counts = { passed: 0, failed: 0, flaky: 0, skipped: 0 };
  private readonly failures: Failure[] = [];
  /** Failed and flaky cases of this run, for the run history (flaky detection, trends). */
  private readonly unstable: { key: string; outcome: string }[] = [];
  private started = Date.now();

  onBegin(): void {
    this.started = Date.now();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const isFinalAttempt = result.retry === test.retries || result.status === 'passed';
    if (!isFinalAttempt && result.status !== 'skipped') return;

    const outcome = test.outcome();
    if ((outcome === 'flaky' || outcome === 'unexpected') && this.unstable.length < MAX_UNSTABLE) {
      const where = `${path.relative(PROJECT_ROOT, test.location.file)}:${test.location.line}`;
      this.unstable.push({ key: `${where} ${test.titlePath().slice(3).join(' › ')}`, outcome });
    }
    if (outcome === 'expected') this.counts.passed++;
    else if (outcome === 'flaky') this.counts.flaky++;
    else if (outcome === 'skipped') this.counts.skipped++;
    else {
      this.counts.failed++;
      if (this.failures.length < this.limits.maxFailures) this.failures.push(this.describe(test, result));
    }
  }

  async onEnd(result: FullResult): Promise<void> {
    const { client, env } = loadConfig();
    const summary = {
      client,
      env,
      status: result.status,
      durationMs: Date.now() - this.started,
      counts: this.counts,
      failures: this.failures,
      omittedFailures: Math.max(0, this.counts.failed - this.failures.length),
    };
    const dir = path.join(PROJECT_ROOT, 'reports');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summary, null, 2));
    fs.writeFileSync(path.join(dir, 'summary.md'), toMarkdown(summary));
    appendHistory(dir, {
      at: new Date().toISOString(),
      client,
      env,
      trigger: process.env.RUN_TRIGGER ?? null,
      status: result.status,
      counts: this.counts,
      unstable: this.unstable,
    });
  }

  private describe(test: TestCase, result: TestResult): Failure {
    const raw = (result.error?.message ?? result.error?.value ?? 'Unknown error').replace(ANSI, '');
    const error =
      raw.length > this.limits.maxErrorChars ? `${raw.slice(0, this.limits.maxErrorChars)}…` : raw;
    const trace = result.attachments.find((a) => a.name === 'trace')?.path;
    return {
      // titlePath = [root, project, file, ...describes, title]; project and file are reported separately.
      title: test.titlePath().slice(3).join(' › '),
      project: test.parent.project()?.name ?? '',
      location: `${path.relative(PROJECT_ROOT, test.location.file)}:${test.location.line}`,
      error,
      trace: trace && path.relative(PROJECT_ROOT, trace),
    };
  }
}

const MAX_UNSTABLE = 200;
const MAX_HISTORY_RUNS = 200;

/** One line per run in reports/history.jsonl, capped so local history stays small (SUS-002). */
function appendHistory(dir: string, entry: object): void {
  const file = path.join(dir, 'history.jsonl');
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : [];
  const kept = [...previous, JSON.stringify(entry)].slice(-MAX_HISTORY_RUNS);
  fs.writeFileSync(file, `${kept.join('\n')}\n`);
}

function toMarkdown(s: {
  client: string;
  env: string;
  status: string;
  durationMs: number;
  counts: Record<string, number>;
  failures: Failure[];
  omittedFailures: number;
}): string {
  const { passed, failed, flaky, skipped } = s.counts;
  const lines = [
    `## ${s.status.toUpperCase()} — ${s.client}/${s.env} (${Math.round(s.durationMs / 1000)}s)`,
    `passed ${passed} · failed ${failed} · flaky ${flaky} · skipped ${skipped}`,
  ];
  for (const f of s.failures) {
    lines.push('', `### ${f.title} [${f.project}]`, f.location, '```', f.error, '```');
    if (f.trace) lines.push(`trace: ${f.trace}`);
  }
  if (s.omittedFailures) lines.push('', `…and ${s.omittedFailures} more failures (see reports/html).`);
  return `${lines.join('\n')}\n`;
}
