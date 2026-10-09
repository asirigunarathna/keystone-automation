import { z } from 'zod';

/**
 * Normalized results model: the seam between the test runner and every integration.
 * Modules emit it, reporters, notifiers and agents consume it. Changing a field is a major
 * change of RESULTS_SCHEMA_VERSION; adding an optional field is a minor one.
 */
export const RESULTS_SCHEMA_VERSION = '1.1.0';

export const CASE_STATUSES = ['passed', 'failed', 'timedOut', 'skipped', 'interrupted'] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const RUN_STATUSES = ['passed', 'failed', 'timedOut', 'interrupted'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const ARTIFACT_KINDS = ['trace', 'screenshot', 'video', 'har', 'dom', 'log', 'attachment'] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const errorInfoSchema = z.object({
  message: z.string(),
  /** FrameworkError code when the failure came from the framework. */
  code: z.string().optional(),
  stack: z.string().optional(),
});

export const artifactSchema = z.object({
  kind: z.enum(ARTIFACT_KINDS),
  name: z.string(),
  contentType: z.string().optional(),
  /** Local file produced by the run. */
  path: z.string().optional(),
  /** Where an ArtifactStore published it. */
  uri: z.string().optional(),
});

/** A measured value, e.g. response time, LCP, throughput. Non-functional modules emit these. */
export const metricSchema = z.object({
  name: z.string().min(1),
  value: z.number(),
  unit: z.string().min(1),
  budget: z.object({ min: z.number().optional(), max: z.number().optional() }).optional(),
});

export interface StepResult {
  title: string;
  status: CaseStatus;
  durationMs: number;
  error?: z.infer<typeof errorInfoSchema>;
  expected?: string;
  actual?: string;
  steps: StepResult[];
}

export const stepResultSchema: z.ZodType<StepResult> = z.lazy(() =>
  z.object({
    title: z.string(),
    status: z.enum(CASE_STATUSES),
    durationMs: z.number().nonnegative(),
    error: errorInfoSchema.optional(),
    /** The step's expected result, declared with step(title, expected, body) (#103). */
    expected: z.string().optional(),
    /** What happened: "as expected", or the failure's first line. */
    actual: z.string().optional(),
    steps: z.array(stepResultSchema),
  }),
);

export const caseResultSchema = z.object({
  /** Stable across runs for the same test. */
  id: z.string().min(1),
  title: z.string(),
  tags: z.array(z.string()).default([]),
  /** Test case id from its @tc tag, and requirement ids from @req tags (traceability, #104). */
  testCaseId: z.string().optional(),
  requirements: z.array(z.string()).default([]),
  status: z.enum(CASE_STATUSES),
  durationMs: z.number().nonnegative(),
  /** Attempts before the recorded one; passed with retries > 0 is flaky. */
  retries: z.number().int().nonnegative().default(0),
  error: errorInfoSchema.optional(),
  steps: z.array(stepResultSchema).default([]),
  metrics: z.array(metricSchema).default([]),
  artifacts: z.array(artifactSchema).default([]),
});

export const suiteRefSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  /** Capability module that ran the suite (web, api, perf, ...). */
  module: z.string().min(1),
  /** Optional finer grouping inside a module, e.g. API layer L0–L4 or a browser. */
  layer: z.string().optional(),
});

export const suiteResultSchema = suiteRefSchema.extend({ cases: z.array(caseResultSchema) });

export const ciContextSchema = z.object({
  system: z.string().min(1),
  branch: z.string().optional(),
  commit: z.string().optional(),
  trigger: z.string().optional(),
  runUrl: z.string().optional(),
});

/** Something that went wrong outside the tests themselves, e.g. a reporter adapter failing. */
export const diagnosticSchema = z.object({
  source: z.string(),
  code: z.string(),
  message: z.string(),
});

export const runResultSchema = z.object({
  schemaVersion: z.literal(RESULTS_SCHEMA_VERSION),
  coreVersion: z.string(),
  id: z.string().min(1),
  client: z.string().min(1),
  env: z.string().min(1),
  status: z.enum(RUN_STATUSES),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime(),
  durationMs: z.number().nonnegative(),
  ci: ciContextSchema.optional(),
  modules: z.array(z.object({ name: z.string(), version: z.string() })).default([]),
  suites: z.array(suiteResultSchema),
  diagnostics: z.array(diagnosticSchema).default([]),
});

export type ErrorInfo = z.infer<typeof errorInfoSchema>;
export type Artifact = z.infer<typeof artifactSchema>;
export type Metric = z.infer<typeof metricSchema>;
export type CaseResult = z.input<typeof caseResultSchema>;
export type SuiteRef = z.infer<typeof suiteRefSchema>;
export type SuiteResult = z.output<typeof suiteResultSchema>;
export type CiContext = z.infer<typeof ciContextSchema>;
export type Diagnostic = z.infer<typeof diagnosticSchema>;
export type RunResult = z.output<typeof runResultSchema>;

export interface RunSummary {
  status: RunStatus;
  total: number;
  passed: number;
  failed: number;
  flaky: number;
  skipped: number;
  durationMs: number;
}

export const isFlaky = (c: Pick<CaseResult, 'status' | 'retries'>): boolean =>
  c.status === 'passed' && (c.retries ?? 0) > 0;

export const isOverBudget = (m: Metric): boolean =>
  (m.budget?.max !== undefined && m.value > m.budget.max) ||
  (m.budget?.min !== undefined && m.value < m.budget.min);

export function summarize(run: Pick<RunResult, 'status' | 'suites' | 'durationMs'>): RunSummary {
  const cases = run.suites.flatMap((s) => s.cases);
  return {
    status: run.status,
    total: cases.length,
    passed: cases.filter((c) => c.status === 'passed' && !isFlaky(c)).length,
    failed: cases.filter((c) => c.status === 'failed' || c.status === 'timedOut').length,
    flaky: cases.filter(isFlaky).length,
    skipped: cases.filter((c) => c.status === 'skipped').length,
    durationMs: run.durationMs,
  };
}
