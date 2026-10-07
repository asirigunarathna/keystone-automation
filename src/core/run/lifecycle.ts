import { randomUUID } from 'node:crypto';
import { FrameworkError } from '../errors';
import { createLogger } from '../logger';
import { CORE_API_VERSION } from '../version';
import type { FrameworkConfig } from '../config/schema';
import { listModules } from '../module/registry';
import {
  assertAdaptersKnown,
  listAdapters,
  resolveAdapters,
  resolveSecrets,
  type ResolvedAdapter,
} from '../ports/registry';
import type { AgentHost, RunStart } from '../ports/contracts';
import {
  RESULTS_SCHEMA_VERSION,
  caseResultSchema,
  runResultSchema,
  summarize,
  type CaseResult,
  type Diagnostic,
  type RunResult,
  type RunStatus,
  type SuiteRef,
  type SuiteResult,
} from '../results/model';

/**
 * Run lifecycle: created → running → finished.
 *
 * start()       resolves CI context, attaches agents, calls Reporter.onRunStart
 * recordCase()  publishes artifacts, calls Reporter.onCaseEnd
 * finish()      builds the RunResult, calls Reporter.onRunEnd, Notifier.notify, detaches agents
 *
 * Adapter failures never fail the run: they are logged and recorded as diagnostics on the result.
 */
export const RUN_PHASES = ['created', 'running', 'finished'] as const;
export type RunPhase = (typeof RUN_PHASES)[number];

export interface RunAdapters {
  reporters?: ResolvedAdapter<'reporter'>[];
  notifiers?: ResolvedAdapter<'notifier'>[];
  ci?: ResolvedAdapter<'ci'>[];
  artifactStores?: ResolvedAdapter<'artifact-store'>[];
  agents?: ResolvedAdapter<'agent'>[];
}

export interface CreateRunOptions {
  config: Pick<FrameworkConfig, 'client' | 'env'>;
  adapters?: RunAdapters;
  /** Versions of the modules in play, recorded on the result. */
  modules?: { name: string; version: string }[];
  /** Defaults to CORE_API_VERSION. */
  coreVersion?: string;
  id?: string;
  now?: () => Date;
}

const log = createLogger('run');

export class Run {
  private phase: RunPhase = 'created';
  private info?: RunStart;
  private result?: RunResult;
  private readonly suites = new Map<string, SuiteResult>();
  private readonly diagnostics: Diagnostic[] = [];
  private readonly adapters: Required<RunAdapters>;
  private readonly now: () => Date;

  constructor(private readonly options: CreateRunOptions) {
    this.adapters = {
      reporters: [],
      notifiers: [],
      ci: [],
      artifactStores: [],
      agents: [],
      ...options.adapters,
    };
    this.now = options.now ?? (() => new Date());
  }

  private get coreVersion(): string {
    return this.options.coreVersion ?? CORE_API_VERSION;
  }

  get currentPhase(): RunPhase {
    return this.phase;
  }

  async start(): Promise<RunStart> {
    this.expectPhase('created', 'start');
    let ci: RunStart['ci'];
    for (const { name, port } of this.adapters.ci) {
      ci = await this.safely(name, () => port.detect());
      if (ci) break;
    }
    this.info = {
      id: this.options.id ?? randomUUID(),
      client: this.options.config.client,
      env: this.options.config.env,
      startedAt: this.now().toISOString(),
      ci,
    };
    this.phase = 'running';
    const host = this.agentHost();
    for (const { name, port } of this.adapters.agents) await this.safely(name, () => port.attach(host));
    for (const { name, port } of this.adapters.reporters) {
      await this.safely(name, () => port.onRunStart?.(this.info!));
    }
    return this.info;
  }

  async recordCase(suite: SuiteRef, result: CaseResult): Promise<void> {
    this.expectPhase('running', 'record a case');
    const parsed = caseResultSchema.parse(result);
    const store = this.adapters.artifactStores[0];
    if (store) {
      for (const artifact of parsed.artifacts) {
        const { path } = artifact;
        if (!path || artifact.uri) continue;
        artifact.uri = await this.safely(store.name, () => store.port.put({ ...artifact, path }));
      }
    }
    const entry = this.suites.get(suite.id) ?? { ...suite, cases: [] };
    entry.cases.push(parsed);
    this.suites.set(suite.id, entry);
    for (const { name, port } of this.adapters.reporters) {
      await this.safely(name, () => port.onCaseEnd?.(suite, parsed));
    }
  }

  /** `status` lets the runner report an interrupted or timed-out run; otherwise it is derived from the cases. */
  async finish(status?: RunStatus): Promise<RunResult> {
    this.expectPhase('running', 'finish');
    const info = this.info!;
    const finishedAt = this.now();
    const suites = [...this.suites.values()];
    const anyFailed = suites.some((s) =>
      s.cases.some((c) => c.status === 'failed' || c.status === 'timedOut'),
    );
    const derived: RunStatus =
      status === 'interrupted' || status === 'timedOut'
        ? status
        : anyFailed || status === 'failed'
          ? 'failed'
          : 'passed';

    this.result = runResultSchema.parse({
      schemaVersion: RESULTS_SCHEMA_VERSION,
      coreVersion: this.coreVersion,
      id: info.id,
      client: info.client,
      env: info.env,
      status: derived,
      startedAt: info.startedAt,
      finishedAt: finishedAt.toISOString(),
      durationMs: Math.max(0, finishedAt.getTime() - Date.parse(info.startedAt)),
      ci: info.ci,
      modules: this.options.modules ?? [],
      suites,
      diagnostics: this.diagnostics,
    });
    this.phase = 'finished';

    const result = this.result;
    for (const { name, port } of this.adapters.reporters)
      await this.safely(name, () => port.onRunEnd(result));
    const summary = summarize(result);
    for (const { name, port } of this.adapters.notifiers)
      await this.safely(name, () => port.notify(summary, result));
    for (const { name, port } of this.adapters.agents) await this.safely(name, () => port.detach?.());
    // Failures raised by reporters and notifiers above land on the same result object.
    result.diagnostics = [...this.diagnostics];
    return result;
  }

  private agentHost(): AgentHost {
    return {
      coreVersion: this.coreVersion,
      listModules,
      listAdapters,
      latestRun: () => this.result,
    };
  }

  private expectPhase(expected: RunPhase, action: string): void {
    if (this.phase !== expected) {
      throw new FrameworkError(`Cannot ${action} a run that is ${this.phase}`, 'RUN_INVALID_PHASE');
    }
  }

  private async safely<T>(source: string, fn: () => T | Promise<T>): Promise<T | undefined> {
    try {
      return await fn();
    } catch (e) {
      const code = e instanceof FrameworkError ? e.code : 'ADAPTER_FAILED';
      const message = e instanceof Error ? e.message : String(e);
      log.error(`Adapter "${source}" failed: ${message}`);
      this.diagnostics.push({ source, code, message });
      return undefined;
    }
  }
}

export const createRun = (options: CreateRunOptions): Run => new Run(options);

/** Builds a run wired to every adapter the client config enables. */
export function openRun(config: FrameworkConfig): Run {
  assertAdaptersKnown(config);
  const secrets = resolveSecrets(config);
  return createRun({
    config,
    modules: listModules().map(({ name, version }) => ({ name, version })),
    adapters: {
      reporters: resolveAdapters('reporter', config, secrets),
      notifiers: resolveAdapters('notifier', config, secrets),
      ci: resolveAdapters('ci', config, secrets),
      artifactStores: resolveAdapters('artifact-store', config, secrets),
      agents: resolveAdapters('agent', config, secrets),
    },
  });
}
