import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';

/**
 * Live run feed for the control room's Test runs pane (#665): every local run writes its events as
 * they happen to ~/.keystone/logs/runs/<id>.jsonl, with an index of the last runs. A failed browser
 * test's video is copied beside it for replay. CI runs never write here (they show from the
 * operations feed); KEYSTONE_RUN_FEED=0 turns it off, a path moves it.
 */
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g;
const KEEP = 20;

export const runFeedDir = (env = process.env): string | null =>
  env.CI || env.KEYSTONE_RUN_FEED === '0'
    ? null
    : (env.KEYSTONE_RUN_FEED ?? path.join(os.homedir(), '.keystone/logs/runs'));

/** First lines of an error, with the expected and received values when the assertion gives them. */
export function failureOf(result: { error?: { message?: string }; errors?: { message?: string }[] }) {
  const raw = (result.error?.message ?? result.errors?.[0]?.message ?? '').replace(ANSI, '');
  const pick = (label: string) =>
    raw
      .match(new RegExp(`^${label}:\\s*(.*)$`, 'm'))?.[1]
      ?.trim()
      .slice(0, 300) ?? null;
  return {
    message:
      raw
        .split('\n')
        .find((l) => l.trim())
        ?.trim()
        .slice(0, 300) ?? '',
    expected: pick('Expected(?: (?:pattern|substring|string|value))?'),
    actual: pick('(?:Received|Actual)(?: (?:string|value))?'),
  };
}

export default class LiveReporter implements Reporter {
  private readonly dir = runFeedDir();
  private id = '';
  private file = '';
  private done = 0;
  private total = 0;
  private projects: string[] = [];
  private counts = { passed: 0, failed: 0, flaky: 0, skipped: 0 };

  printsToStdio(): boolean {
    return false;
  }

  private write(event: Record<string, unknown>): void {
    if (!this.dir) return;
    try {
      fs.appendFileSync(this.file, `${JSON.stringify({ t: new Date().toISOString(), ...event })}\n`);
    } catch {
      /* the feed is a convenience: a full disk never fails the run */
    }
  }

  private index(status: string): void {
    if (!this.dir) return;
    const file = path.join(this.dir, 'index.json');
    let runs: Record<string, unknown>[] = [];
    try {
      runs = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      /* first run */
    }
    const entry = {
      id: this.id,
      projects: this.projects,
      status,
      total: this.total,
      done: this.done,
      ...this.counts,
      updated: new Date().toISOString(),
    };
    runs = [entry, ...runs.filter((r) => r.id !== this.id)];
    for (const old of runs.slice(KEEP)) {
      fs.rmSync(path.join(this.dir, `${String(old.id)}.jsonl`), { force: true });
      fs.rmSync(path.join(this.dir, 'media', String(old.id)), { recursive: true, force: true });
    }
    fs.writeFileSync(file, JSON.stringify(runs.slice(0, KEEP)));
  }

  onBegin(config: FullConfig, suite: Suite): void {
    if (!this.dir) return;
    fs.mkdirSync(this.dir, { recursive: true });
    this.id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`;
    this.file = path.join(this.dir, `${this.id}.jsonl`);
    this.total = suite.allTests().length;
    this.projects = [...new Set(suite.allTests().map((t) => t.parent.project()?.name ?? ''))].filter(
      (n) => n && n !== 'keystone-phase',
    );
    const meta = config.metadata as Record<string, unknown>;
    this.write({
      event: 'begin',
      id: this.id,
      client: meta.client ?? null,
      env: meta.env ?? null,
      trigger: meta.trigger ?? null,
      projects: [...new Set(suite.allTests().map((t) => t.parent.project()?.name ?? ''))].filter(Boolean),
      total: this.total,
      watched: Boolean(process.env.PW_TEST_CONNECT_WS_ENDPOINT),
    });
    this.index('running');
  }

  onTestBegin(test: TestCase): void {
    this.write({
      event: 'test',
      title: test.titlePath().slice(2).join(' › '),
      project: test.parent.project()?.name ?? '',
    });
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    if (!this.dir) return;
    if (result.retry < test.retries && result.status !== 'passed' && result.status !== 'skipped') return;
    this.done++;
    const outcome = test.outcome();
    const status =
      outcome === 'flaky'
        ? 'flaky'
        : outcome === 'skipped'
          ? 'skipped'
          : result.status === 'passed'
            ? 'passed'
            : 'failed';
    this.counts[
      status === 'flaky'
        ? 'flaky'
        : status === 'skipped'
          ? 'skipped'
          : status === 'passed'
            ? 'passed'
            : 'failed'
    ]++;
    let video: string | null = null;
    const source = result.attachments.find((a) => a.name === 'video' && a.path)?.path;
    if (status === 'failed' && source && fs.existsSync(source)) {
      const media = path.join(this.dir, 'media', this.id);
      fs.mkdirSync(media, { recursive: true });
      video = `media/${this.id}/${this.done}.webm`;
      fs.copyFileSync(source, path.join(this.dir, video));
    }
    this.write({
      event: 'result',
      title: test.titlePath().slice(2).join(' › '),
      project: test.parent.project()?.name ?? '',
      file: path.relative(process.cwd(), test.location.file),
      status,
      durationMs: result.duration,
      ...(status === 'failed' ? failureOf(result) : {}),
      video,
    });
    this.index('running');
  }

  onEnd(result: FullResult): void {
    this.write({ event: 'end', status: result.status, durationMs: result.duration, ...this.counts });
    this.index(result.status);
  }
}
