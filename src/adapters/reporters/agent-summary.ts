import fs from 'node:fs';
import path from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { clientRoot, classifyFailure, knownFix, loadConfig, loadFailureKb, PROJECT_ROOT } from '@core';

interface Failure {
  title: string;
  project: string;
  location: string;
  error: string;
  trace?: string;
  /** Most likely cause (#277) and a fix recorded for a similar failure (#278). */
  cause?: string;
  fix?: { text: string; confidence: number };
  /** The failing step with its expected and actual result (#106). */
  step?: { title: string; expected?: string; actual: string };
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
  private readonly kb = loadFailureKb(path.join(clientRoot(loadConfig().client), 'failure-kb.json'));
  private readonly counts = { passed: 0, failed: 0, flaky: 0, skipped: 0 };
  /** Results per API layer (@layer:L0…L4) and amber findings (reported, not failing). */
  private readonly layers: Record<string, { passed: number; failed: number; skipped: number }> = {};
  private readonly amber: string[] = [];
  private readonly known: string[] = [];
  /** Locators healed in this run, as fix proposals (#111). */
  private readonly heals = new Map<string, object>();
  /** API calls made by this run (api module request metrics), for the usage budget (#226). */
  private apiCalls = 0;
  /** One line per load case (perf module). */
  private readonly perf: string[] = [];
  /** Lens → pages inspected and findings (#74). */
  private readonly lenses: Record<string, { pages: number; red: number; amber: number; enforced: boolean }> =
    {};
  /** Requirement id → cases covering it, with their outcome (traceability, #104). */
  private readonly requirements = new Map<string, { title: string; outcome: string }[]>();
  private readonly failures: Failure[] = [];
  /** Why cases were not run (#638): every skip is accounted for by its reason; a skip without one says so. */
  private readonly notRun = new Map<string, { count: number; examples: string[] }>();
  /** Failed and flaky cases of this run, for the run history (flaky detection, trends). */
  private readonly unstable: { key: string; outcome: string }[] = [];
  private started = Date.now();

  onBegin(): void {
    this.started = Date.now();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    // Internal projects (the phase marker, #585) order the run; they are not the client's cases.
    if ((test.parent.project()?.metadata as { internal?: boolean } | undefined)?.internal) return;
    const isFinalAttempt = result.retry === test.retries || result.status === 'passed';
    if (!isFinalAttempt && result.status !== 'skipped') return;

    const outcome = test.outcome();
    this.apiCalls += result.attachments.filter((a) => a.name.startsWith('metric:api.request:')).length;
    for (const req of test.tags.filter((t) => t.startsWith('@req:')).map((t) => t.slice(5))) {
      const list = this.requirements.get(req) ?? [];
      list.push({ title: test.titlePath().slice(3).join(' › '), outcome });
      this.requirements.set(req, list);
    }
    const layer = test.tags.find((t) => t.startsWith('@layer:'))?.slice(7);
    if (layer) {
      const l = (this.layers[layer] ??= { passed: 0, failed: 0, skipped: 0 });
      if (outcome === 'skipped') l.skipped++;
      else if (outcome === 'unexpected') l.failed++;
      else l.passed++;
    }
    for (const a of test.annotations.filter((x) => x.type === 'lens' && x.description)) {
      const { lens, red, amber, enforced } = JSON.parse(a.description!) as {
        lens: string;
        red: number;
        amber: number;
        enforced: boolean;
      };
      const l = (this.lenses[lens] ??= { pages: 0, red: 0, amber: 0, enforced });
      l.pages++;
      l.red += red;
      l.amber += amber;
    }
    for (const a of test.annotations.filter((x) => x.type === 'heal-proposal' && x.description)) {
      const p = JSON.parse(a.description!) as { source?: string; element: string };
      this.heals.set(`${p.source}#${p.element}`, p);
    }
    for (const a of test.annotations.filter((x) => x.type === 'security' && x.description))
      if (this.perf.length < this.limits.maxFailures) this.perf.push(`security: ${a.description!}`);
    for (const a of test.annotations.filter((x) => x.type === 'perf' && x.description))
      if (this.perf.length < this.limits.maxFailures) this.perf.push(a.description!);
    for (const a of test.annotations.filter((x) => x.type === 'known-failure')) {
      if (this.known.length < this.limits.maxFailures)
        this.known.push(`${test.titlePath().slice(3).join(' › ')} — ${a.description}`);
    }
    for (const a of test.annotations.filter((x) => x.type === 'amber')) {
      if (this.amber.length < this.limits.maxFailures)
        this.amber.push(`${test.titlePath().slice(3).join(' › ')}: ${a.description}`);
    }
    if ((outcome === 'flaky' || outcome === 'unexpected') && this.unstable.length < MAX_UNSTABLE) {
      const where = `${path.relative(PROJECT_ROOT, test.location.file)}:${test.location.line}`;
      this.unstable.push({ key: `${where} ${test.titlePath().slice(3).join(' › ')}`, outcome });
    }
    if (outcome === 'expected') this.counts.passed++;
    else if (outcome === 'flaky') this.counts.flaky++;
    else if (outcome === 'skipped') {
      this.counts.skipped++;
      const reason =
        test.annotations.find((a) => (a.type === 'not-run' || a.type === 'skip') && a.description)
          ?.description ?? 'no reason given (a skip should always say why)';
      const n = this.notRun.get(reason) ?? { count: 0, examples: [] };
      n.count++;
      if (n.examples.length < 3) n.examples.push(test.titlePath().slice(3).join(' › '));
      this.notRun.set(reason, n);
    } else {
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
      ci: Boolean(process.env.CI),
      apiCalls: this.apiCalls,
      counts: this.counts,
      failures: this.failures,
      omittedFailures: Math.max(0, this.counts.failed - this.failures.length),
      layers: this.layers,
      amber: this.amber,
      knownFailures: this.known,
      lenses: this.lenses,
      perf: this.perf,
      healed: this.heals.size,
      notRun: [...this.notRun].map(([reason, n]) => ({ reason, ...n })).sort((a, b) => b.count - a.count),
      requirements: [...this.requirements].map(([id, cases]) => ({
        id,
        status: cases.some((c) => c.outcome === 'unexpected')
          ? 'failed'
          : cases.every((c) => c.outcome === 'skipped')
            ? 'not tested'
            : 'passed',
        cases: cases.length,
      })),
    };
    const dir = path.join(PROJECT_ROOT, 'reports');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summary, null, 2));
    fs.writeFileSync(path.join(dir, 'summary.md'), toMarkdown(summary));
    const proposals = path.join(dir, 'heal-proposals.json');
    if (this.heals.size) fs.writeFileSync(proposals, JSON.stringify([...this.heals.values()], null, 2));
    else fs.rmSync(proposals, { force: true });
    if (this.requirements.size)
      fs.writeFileSync(path.join(dir, 'traceability.md'), traceability(this.requirements));
    const usage = usageLine(
      dir,
      client,
      summary.durationMs,
      this.apiCalls,
      loadConfig().sustainability.budgets,
    );
    if (usage) fs.appendFileSync(path.join(dir, 'summary.md'), `\n${usage}\n`);
    const health = pipelineHealth(dir, client, {
      status: result.status,
      durationMs: Date.now() - this.started,
      flaky: this.counts.flaky,
    });
    if (health) fs.appendFileSync(path.join(dir, 'summary.md'), `\n${health}\n`);
    appendHistory(dir, {
      at: new Date().toISOString(),
      client,
      env,
      trigger: process.env.RUN_TRIGGER ?? null,
      status: result.status,
      durationMs: Date.now() - this.started,
      counts: this.counts,
      unstable: this.unstable,
    });
  }

  private describe(test: TestCase, result: TestResult): Failure {
    const fixedKnownFailure =
      result.status === 'passed' && test.expectedStatus === 'failed'
        ? 'Registered as a known failure but passed: the defect looks fixed — remove its entry from known-failures.json (DEF-002).'
        : undefined;
    const raw = (
      fixedKnownFailure ??
      result.error?.message ??
      result.error?.value ??
      'Unknown error'
    ).replace(ANSI, '');
    const error =
      raw.length > this.limits.maxErrorChars ? `${raw.slice(0, this.limits.maxErrorChars)}…` : raw;
    const trace = result.attachments.find((a) => a.name === 'trace')?.path;
    const failedStep = deepestFailedStep(result.steps);
    const expected = failedStep
      ? test.annotations
          .filter((a) => a.type === 'step-expected' && a.description)
          .map((a) => JSON.parse(a.description!) as { title: string; expected: string })
          .find((a) => a.title === failedStep.title)?.expected
      : undefined;
    const { category, reason } = classifyFailure({ error: raw, outcome: test.outcome() });
    const fix = knownFix(this.kb, raw);
    return {
      cause: `${category} — ${reason}`,
      fix: fix && { text: fix.fix, confidence: fix.confidence },
      // titlePath = [root, project, file, ...describes, title]; project and file are reported separately.
      title: test.titlePath().slice(3).join(' › '),
      project: test.parent.project()?.name ?? '',
      location: `${path.relative(PROJECT_ROOT, test.location.file)}:${test.location.line}`,
      error,
      trace: trace && path.relative(PROJECT_ROOT, trace),
      step: failedStep && {
        title: failedStep.title,
        expected,
        actual:
          (failedStep.error?.message ?? '')
            .replace(ANSI, '')
            .split('\n')
            .find((l) => l.trim()) ?? '',
      },
    };
  }
}

/** Usage against budgets: run minutes, API calls, CI minutes this month (from history). */
export function usageLine(
  dir: string,
  client: string,
  durationMs: number,
  apiCalls: number,
  budgets: { runMinutes?: number; apiCallsPerRun?: number; ciMinutesPerMonth?: number },
): string | undefined {
  const parts: string[] = [];
  const worst: number[] = [];
  const show = (label: string, used: number, budget: number | undefined, unit = '') => {
    if (budget === undefined) return parts.push(`${label} ${used}${unit}`);
    worst.push(used / budget);
    parts.push(`${label} ${used}${unit} of ${budget}${unit} (${Math.round((used / budget) * 100)}%)`);
  };
  const minutes = Math.round((durationMs / 60_000) * 10) / 10;
  show('run', minutes, budgets.runMinutes, ' min');
  show('API calls', apiCalls, budgets.apiCallsPerRun);
  if (budgets.ciMinutesPerMonth !== undefined) {
    const month = new Date().toISOString().slice(0, 7);
    const file = path.join(dir, 'history.jsonl');
    const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : [];
    const past = lines
      .map((l) => JSON.parse(l) as { at: string; client: string; ci?: boolean; durationMs?: number })
      .filter((r) => r.ci && r.client === client && r.at.startsWith(month))
      .reduce((sum, r) => sum + (r.durationMs ?? 0), 0);
    const used = Math.round(((past + (process.env.CI ? durationMs : 0)) / 60_000) * 10) / 10;
    show('CI this month', used, budgets.ciMinutesPerMonth, ' min');
  }
  const max = Math.max(0, ...worst);
  const note =
    max >= 1
      ? ' — over budget: run locally (npm run ks -- run --target container)'
      : max >= 0.8
        ? ' — warning: over 80% of a budget'
        : '';
  return `Usage: ${parts.join(' · ')}${note}`;
}

/**
 * Pipeline health (QAOps, #532): over this client's last runs including this one — how many
 * passed, flaky cases per run and the median duration — so QA, Dev and Ops read the same signal.
 */
export function pipelineHealth(
  dir: string,
  client: string,
  current: { status: string; durationMs: number; flaky: number },
  window = 10,
): string | undefined {
  const file = path.join(dir, 'history.jsonl');
  const past = (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : [])
    .map(
      (l) =>
        JSON.parse(l) as { client: string; status: string; durationMs?: number; counts?: { flaky?: number } },
    )
    .filter((r) => r.client === client)
    .map((r) => ({ status: r.status, durationMs: r.durationMs ?? 0, flaky: r.counts?.flaky ?? 0 }));
  const runs = [...past, current].slice(-window);
  if (runs.length < 2) return undefined;
  const passed = runs.filter((r) => r.status === 'passed').length;
  const flaky = runs.reduce((sum, r) => sum + r.flaky, 0) / runs.length;
  const sorted = runs.map((r) => r.durationMs).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  const minutes = (ms: number) => Math.round((ms / 60_000) * 10) / 10;
  return `Pipeline health (last ${runs.length} runs): ${passed}/${runs.length} passed · ${Math.round(flaky * 10) / 10} flaky cases per run · median ${minutes(median)} min`;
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

function deepestFailedStep(steps: TestResult['steps']): TestResult['steps'][number] | undefined {
  for (const step of steps) {
    if (step.category !== 'test.step' || !step.error) continue;
    return deepestFailedStep(step.steps) ?? step;
  }
  return undefined;
}

function traceability(reqs: Map<string, { title: string; outcome: string }[]>): string {
  const label = (o: string) =>
    ({ expected: 'passed', flaky: 'flaky', skipped: 'skipped', unexpected: 'FAILED' })[o] ?? o;
  const rows = [...reqs]
    .sort(
      ([a, x], [b, y]) =>
        Number(y.some((c) => c.outcome === 'unexpected')) -
          Number(x.some((c) => c.outcome === 'unexpected')) || a.localeCompare(b),
    )
    .flatMap(([id, cases]) => cases.map((c, i) => `| ${i ? '' : id} | ${label(c.outcome)} | ${c.title} |`));
  return `# Traceability\n\n| Requirement | Outcome | Case |\n| --- | --- | --- |\n${rows.join('\n')}\n`;
}

export function toMarkdown(s: {
  client: string;
  env: string;
  status: string;
  durationMs: number;
  counts: Record<string, number>;
  failures: Failure[];
  omittedFailures: number;
  layers: Record<string, { passed: number; failed: number; skipped: number }>;
  amber: string[];
  knownFailures: string[];
  lenses: Record<string, { pages: number; red: number; amber: number; enforced: boolean }>;
  perf: string[];
  healed: number;
  notRun?: { reason: string; count: number; examples: string[] }[];
  requirements: { id: string; status: string; cases: number }[];
}): string {
  const { passed, failed, flaky, skipped } = s.counts;
  // A run that executed nothing is never shown as passed (#638): it says NOT RUN, and why, below.
  const executed = (passed ?? 0) + (failed ?? 0) + (flaky ?? 0);
  const headline = !executed && skipped ? 'NOT RUN' : s.status.toUpperCase();
  const lines = [
    `## ${headline} — ${s.client}/${s.env} (${Math.round(s.durationMs / 1000)}s)`,
    `passed ${passed} · failed ${failed} · flaky ${flaky} · skipped ${skipped}`,
  ];
  if (s.notRun?.length) lines.push('', 'Not run:', ...s.notRun.map((n) => `- ${n.count} × ${n.reason}`));
  if (s.requirements.length) {
    const failing = s.requirements.filter((r) => r.status === 'failed').map((r) => r.id);
    const untested = s.requirements.filter((r) => r.status === 'not tested').map((r) => r.id);
    lines.push(
      '',
      `Requirements: ${s.requirements.length} covered — failing: ${failing.length ? failing.join(', ') : 'none'}` +
        `${untested.length ? ` · not tested in this run: ${untested.join(', ')}` : ''} (reports/traceability.md)`,
    );
  }
  const layerNames = Object.keys(s.layers).sort((a, b) => a.localeCompare(b, 'en'));
  if (layerNames.length) {
    lines.push(
      '',
      `API layers: ${layerNames
        .map((l) => `${l} ${s.layers[l]!.passed}✓ ${s.layers[l]!.failed}✗ ${s.layers[l]!.skipped}–`)
        .join(' · ')}`,
    );
  }
  if (s.healed)
    lines.push(
      '',
      `Healed locators: ${s.healed} — review and apply: npm run ui -- heal --apply (reports/heal-proposals.json)`,
    );
  if (s.perf.length) lines.push('', 'Performance and security:', ...s.perf.map((p) => `- ${p}`));
  const lensNames = Object.keys(s.lenses).sort((a, b) => a.localeCompare(b, 'en'));
  if (lensNames.length) {
    lines.push(
      '',
      `Lenses: ${lensNames
        .map((n) => {
          const l = s.lenses[n]!;
          const red = `${l.red} red${l.enforced || !l.red ? '' : ' (report only)'}`;
          return `${n} ${l.pages} page${l.pages === 1 ? '' : 's'} (${l.red || l.amber ? `${red}, ${l.amber} amber` : 'clean'})`;
        })
        .join(' · ')}`,
    );
  }
  if (s.amber.length) lines.push('', 'Amber (reported, not failing):', ...s.amber.map((a) => `- ${a}`));
  if (s.knownFailures.length) {
    lines.push(
      '',
      'Known failures (registered, ran as expected failures):',
      ...s.knownFailures.map((k) => `- ${k}`),
    );
  }
  for (const f of s.failures) {
    lines.push('', `### ${f.title} [${f.project}]`, f.location);
    if (f.cause) lines.push(`cause: ${f.cause}`);
    if (f.fix) lines.push(`known fix (${Math.round(f.fix.confidence * 100)}% match): ${f.fix.text}`);
    lines.push('```', f.error, '```');
    if (f.step) {
      lines.push(
        `step: ${f.step.title}${f.step.expected ? ` — expected: ${f.step.expected}` : ''} — actual: ${f.step.actual}`,
      );
    }
    if (f.trace) lines.push(`replay: npx playwright show-trace ${f.trace}`);
  }
  if (s.omittedFailures) lines.push('', `…and ${s.omittedFailures} more failures (see reports/html).`);
  return `${lines.join('\n')}\n`;
}
