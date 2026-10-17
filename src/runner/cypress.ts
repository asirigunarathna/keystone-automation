// Must load before the core: it fixes the framework root for Cypress's working directory.
import './cypress-root';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  loadConfig,
  openRun,
  PROJECT_ROOT,
  type Artifact,
  type CaseResult,
  type Metric,
  type StepResult,
  type SuiteRef,
} from '@core';

/**
 * Cypress bridge (#72, ADR 0014, ADR 0019): a Cypress team keeps Cypress and its results reach the
 * same results model, summary, gates, traceability and adapters as every other tool.
 *
 * cypress.config:  import { keystoneCypress } from '@keystone/runtime/cypress';
 *                  e2e: { setupNodeEvents(on, config) { keystoneCypress(on); return config; } }
 * support file:    import '@keystone/runtime/cypress/support';
 * in specs:        cy.step('Pay', 'Order confirmed', () => { … }); cy.metric('checkout', 812, { unit: 'ms', max: 1500 });
 *                  tags in titles: it('pays @smoke @req:ORD-1 @tc:TC-7', …)
 */

/** What Cypress hands to after:spec (the fields the bridge reads; stable across Cypress 13–16). */
export interface CypressSpecResults {
  tests: {
    title: string[];
    state: 'passed' | 'failed' | 'pending' | 'skipped';
    displayError: string | null;
    duration?: number;
    attempts: { state: string }[];
  }[];
  screenshots: { path: string }[];
  video?: string | null;
}

/** Step and metric events sent from the browser through cy.task (support file). */
export type CypressEvent =
  | {
      kind: 'step';
      test: string[];
      attempt: number;
      title: string;
      expected?: string;
      event: 'start' | 'end';
      at: number;
    }
  | { kind: 'metric'; test: string[]; attempt: number; metric: Metric };

const TAG = /@[\w:./-]+/g;
const STATUS: Record<CypressSpecResults['tests'][number]['state'], CaseResult['status']> = {
  passed: 'passed',
  failed: 'failed',
  pending: 'skipped',
  skipped: 'skipped',
};
const firstLine = (s: string) => s.split('\n').find((l) => l.trim()) ?? s;
const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** The steps of one attempt: started and ended steps passed; a step never ended failed with the error. */
function stepsOf(events: readonly CypressEvent[], error: string | null): StepResult[] {
  const steps: StepResult[] = [];
  const open = new Map<string, { step: StepResult; at: number }>();
  for (const e of events) {
    if (e.kind !== 'step') continue;
    if (e.event === 'start') {
      const step: StepResult = {
        title: e.title,
        status: 'passed',
        durationMs: 0,
        expected: e.expected,
        steps: [],
      };
      steps.push(step);
      open.set(e.title, { step, at: e.at });
    } else {
      const started = open.get(e.title);
      if (!started) continue;
      started.step.durationMs = Math.max(0, e.at - started.at);
      started.step.actual = started.step.expected ? 'as expected' : undefined;
      open.delete(e.title);
    }
  }
  for (const { step } of open.values()) {
    step.status = 'failed';
    step.error = error ? { message: firstLine(error) } : undefined;
    step.actual = error ? firstLine(error) : 'did not finish';
  }
  return steps;
}

/** One spec's Cypress results as results-model cases (exported for the conformance suite). */
export function cypressCases(
  spec: string,
  results: CypressSpecResults,
  events: readonly CypressEvent[] = [],
): CaseResult[] {
  return results.tests.map((t) => {
    const title = t.title.join(' › ');
    const tags = [...new Set(t.title.join(' ').match(TAG) ?? [])];
    const attempt = Math.max(0, t.attempts.length - 1);
    const mine = events.filter((e) => same(e.test, t.title) && e.attempt === attempt);
    const status = STATUS[t.state];
    // Cypress names screenshots "<describe> -- <test> (failed)[ (attempt n)].png".
    const shot = `${t.title.join(' -- ')} (failed)`;
    const artifacts: Artifact[] =
      status === 'failed'
        ? [
            ...results.screenshots
              .filter((s) => path.basename(s.path).startsWith(shot))
              .map((s) => ({
                kind: 'screenshot' as const,
                name: path.basename(s.path),
                contentType: 'image/png',
                path: s.path,
              })),
            ...(results.video
              ? [
                  {
                    kind: 'video' as const,
                    name: path.basename(results.video),
                    contentType: 'video/mp4',
                    path: results.video,
                  },
                ]
              : []),
          ]
        : [];
    return {
      id: `cypress:${spec}:${t.title.join(' > ')}`,
      title,
      tags,
      testCaseId: tags.find((x) => x.startsWith('@tc:'))?.slice(4),
      requirements: tags.filter((x) => x.startsWith('@req:')).map((x) => x.slice(5)),
      status,
      durationMs: Math.max(0, t.duration ?? 0),
      retries: attempt,
      error: status === 'failed' && t.displayError ? { message: t.displayError } : undefined,
      steps: stepsOf(mine, status === 'failed' ? t.displayError : null),
      metrics: mine.flatMap((e) => (e.kind === 'metric' ? [e.metric] : [])),
      artifacts,
    };
  });
}

/** The suite a spec reports as: Cypress is a web tool beside Playwright (layer "cypress"). */
export const cypressSuite = (spec: string): SuiteRef => ({
  id: `cypress:${spec}`,
  name: spec,
  module: 'web',
  layer: 'cypress',
});

type On = (event: string, handler: unknown) => void;

/** The results importer: the installed runtime's CLI, or the Keystone repository's script. */
const importer = (): string =>
  [
    path.join(__dirname, '../cli/import-results.mjs'),
    path.join(PROJECT_ROOT, 'scripts/import-results.mjs'),
  ].find((f) => fs.existsSync(f)) ?? 'import-results.mjs';

/**
 * Registers the bridge: the browser's step and metric events, each spec's cases, and the run with
 * every adapter the client config enables (summary, gate, trackers, notifiers) when Cypress ends.
 */
export function keystoneCypress(on: On): void {
  const events: CypressEvent[] = [];
  const suites: { suite: SuiteRef; cases: CaseResult[] }[] = [];
  on('task', {
    'keystone:step': (e: Omit<Extract<CypressEvent, { kind: 'step' }>, 'kind'>) => {
      events.push({ kind: 'step', ...e });
      return null;
    },
    'keystone:metric': (e: Omit<Extract<CypressEvent, { kind: 'metric' }>, 'kind'>) => {
      events.push({ kind: 'metric', ...e });
      return null;
    },
  });
  on('after:spec', (spec: { relative: string }, results: CypressSpecResults | undefined) => {
    if (!results) return;
    suites.push({ suite: cypressSuite(spec.relative), cases: cypressCases(spec.relative, results, events) });
    events.length = 0;
  });
  on('after:run', async () => {
    // Cypress's run sits beside the Playwright run: its results file is its own, never the other's.
    const file = path.join(PROJECT_ROOT, 'reports/cypress-results.json');
    const config = loadConfig();
    const json = config.adapters['json-results'];
    const run = openRun({
      ...config,
      adapters: {
        ...config.adapters,
        'json-results': { enabled: json?.enabled ?? true, options: { ...json?.options, outputFile: file } },
      },
    });
    await run.start();
    for (const { suite, cases } of suites) for (const c of cases) await run.recordCase(suite, c);
    const failed = suites.some(({ cases }) => cases.some((c) => c.status === 'failed'));
    const result = await run.finish(failed ? 'failed' : 'passed');
    // Into the summary people, agents and the gate read first, beside every other tool's results.
    if (!fs.existsSync(file)) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(result, null, 2));
    }
    execFileSync(process.execPath, [importer(), 'keystone', file, '--name', 'cypress'], { stdio: 'inherit' });
  });
}
