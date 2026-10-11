import type { CaseResult, StepResult } from '../results/model';

/**
 * Tool parity, proven (ADR 0019, #495): every tool bridge runs the same reference scenario in its
 * own tool, and its parity level is computed from the results it produces — never claimed.
 *
 * The scenario, in any tool (titles contain the keys below):
 *   conformance passes   tags @smoke @req:REQ-1 @tc:TC-1; a step with an expected result; one
 *                        metric with a budget
 *   conformance fails    a step with expected "Total 10" whose actual differs; an evidence file
 *   conformance skips    skipped by the tool
 *   conformance retries  fails on the first attempt, passes on the retry
 */
export const PARITY_LEVELS = ['P0', 'P1', 'P2', 'P3', 'P4'] as const;
export type ParityLevel = (typeof PARITY_LEVELS)[number];

export const SCENARIO = {
  passes: 'conformance passes',
  fails: 'conformance fails',
  skips: 'conformance skips',
  retries: 'conformance retries',
} as const;

/** Evidence a check reads: the scenario's cases as the bridge recorded them. */
export type ScenarioCases = Partial<Record<keyof typeof SCENARIO, CaseResult>>;

export interface ConformanceCheck {
  id: string;
  level: Exclude<ParityLevel, 'P0'>;
  /** What the client gets when the check passes. */
  description: string;
  /** undefined when the bridge conforms, otherwise the reason it does not. */
  check(cases: ScenarioCases): string | undefined;
}

const missing = (key: keyof typeof SCENARIO) => `case "${SCENARIO[key]}" not recorded`;

export const CONFORMANCE_CHECKS: readonly ConformanceCheck[] = [
  {
    id: 'results.statuses',
    level: 'P1',
    description: 'Passed, failed and skipped cases land in the results model with their status',
    check: ({ passes, fails, skips }) => {
      if (!passes) return missing('passes');
      if (!fails) return missing('fails');
      if (!skips) return missing('skips');
      if (passes.status !== 'passed') return `"${SCENARIO.passes}" is ${passes.status}`;
      if (fails.status !== 'failed') return `"${SCENARIO.fails}" is ${fails.status}`;
      if (skips.status !== 'skipped') return `"${SCENARIO.skips}" is ${skips.status}`;
      return undefined;
    },
  },
  {
    id: 'results.failure-message',
    level: 'P1',
    description: 'A failure carries its message for summaries, triage and the gate',
    check: ({ fails }) => (fails?.error?.message ? undefined : 'the failed case has no error message'),
  },
  {
    id: 'steps.expected-actual',
    level: 'P2',
    description: 'Steps are recorded with expected and actual results',
    check: ({ passes, fails }) => {
      const flat = (steps: readonly StepResult[] = []): StepResult[] =>
        steps.flatMap((x) => [x, ...flat(x.steps)]);
      if (!flat(passes?.steps as StepResult[] | undefined).some((s) => s.expected))
        return 'passing steps carry no expected result';
      const failing = flat(fails?.steps as StepResult[] | undefined).find((s) => s.status === 'failed');
      if (!failing) return 'the failed case has no failing step';
      if (!failing.expected || !failing.actual) return 'the failing step lacks expected or actual';
      return undefined;
    },
  },
  {
    id: 'tags.traceability',
    level: 'P2',
    description: 'Tags reach run policy and requirement and test-case traceability',
    check: ({ passes }) => {
      if (!passes?.tags?.includes('@smoke')) return 'tags are not recorded';
      if (!passes.requirements?.includes('REQ-1')) return '@req:REQ-1 is not a requirement link';
      if (passes.testCaseId !== 'TC-1') return '@tc:TC-1 is not the test case id';
      return undefined;
    },
  },
  {
    id: 'results.retries',
    level: 'P2',
    description: 'Retries are counted and only the final attempt decides the status (flaky detection)',
    check: ({ retries }) => {
      if (!retries) return missing('retries');
      if (retries.status !== 'passed') return `"${SCENARIO.retries}" is ${retries.status}`;
      if (!retries.retries) return 'the retry is not counted';
      return undefined;
    },
  },
  {
    id: 'evidence.on-failure',
    level: 'P3',
    description: 'Failures carry evidence files for defect bundles',
    check: ({ fails }) => (fails?.artifacts?.length ? undefined : 'the failed case has no evidence'),
  },
  {
    id: 'metrics.budgets',
    level: 'P3',
    description: 'Measurements arrive as metrics with budgets for gates and trends',
    check: ({ passes }) =>
      passes?.metrics?.some((m) => m.budget) ? undefined : 'no metric with a budget recorded',
  },
];

/**
 * Engine services carved from the best tools (docs/product/capabilities.md). A P3 claim names the
 * services whose checks exist; each service gains its check with the card that carves it.
 */
export const ENGINE_SERVICES = [
  'wait-policy',
  'locator-healing',
  'network-control',
  'session-reuse',
  'test-data',
  'workload-profile',
  'sla-profile',
  'baselines',
] as const;

export interface ConformanceReport {
  level: ParityLevel;
  checks: { id: string; level: ParityLevel; passed: boolean; reason?: string }[];
  /** Engine services without a check yet: the level never covers them. */
  unchecked: readonly string[];
}

/** Finds the scenario's cases among a bridge's results. */
export function scenarioCases(cases: readonly CaseResult[]): ScenarioCases {
  const found: ScenarioCases = {};
  for (const [key, title] of Object.entries(SCENARIO) as [keyof typeof SCENARIO, string][]) {
    const c = cases.find((x) => x.title.includes(title));
    if (c) found[key] = c;
  }
  return found;
}

/** The highest level whose checks, and all lower levels' checks, pass. */
export function assessConformance(cases: readonly CaseResult[]): ConformanceReport {
  const evidence = scenarioCases(cases);
  const checks = CONFORMANCE_CHECKS.map((c) => {
    const reason = c.check(evidence);
    return { id: c.id, level: c.level, passed: !reason, ...(reason ? { reason } : {}) };
  });
  let level: ParityLevel = 'P0';
  for (const l of ['P1', 'P2', 'P3'] as const) {
    const atLevel = checks.filter((c) => c.level === l);
    if (atLevel.length && atLevel.every((c) => c.passed)) level = l;
    else break;
  }
  return { level, checks, unchecked: ENGINE_SERVICES };
}
