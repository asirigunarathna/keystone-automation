import type { Logger } from '../logger';
import type { FrameworkConfig } from '../config/schema';
import type { LifecycleDescriptor } from '../lifecycle/descriptor';
import type { Artifact, CaseResult, CiContext, RunResult, RunSummary, SuiteRef } from '../results/model';

/**
 * Ports: extension points the core owns and adapters implement.
 * Adding a port or an optional member is a minor change; changing one is a major change.
 * Every member may be async; the run lifecycle awaits it and isolates its failures.
 */

/** Identity of a run before any test has finished. */
export interface RunStart {
  id: string;
  client: string;
  env: string;
  startedAt: string;
  ci?: CiContext;
}

/** Consumes results: HTML, JUnit, Allure, issue bundles, dashboards. */
export interface Reporter {
  onRunStart?(run: RunStart): void | Promise<void>;
  onCaseEnd?(suite: SuiteRef, result: CaseResult): void | Promise<void>;
  onRunEnd(run: RunResult): void | Promise<void>;
}

/** Sends a short outcome to people: Slack, Teams, e-mail. */
export interface Notifier {
  notify(summary: RunSummary, run: RunResult): void | Promise<void>;
}

/** Resolves secrets by key: env, Vault, cloud secret managers. Returns undefined when unknown. */
export interface SecretsProvider {
  get(key: string): string | undefined | Promise<string | undefined>;
}

/** Describes the CI run the tests execute in. Returns undefined when not running in that system. */
export interface CiContextProvider {
  detect(): CiContext | undefined;
}

/** Publishes run artifacts (traces, screenshots, videos) and returns where they live. */
export interface ArtifactStore {
  put(artifact: Artifact & { path: string }): Promise<string>;
}

/** Read-only view of the framework that agent adapters (e.g. an MCP server) expose as tools. */
export interface AgentHost {
  readonly coreVersion: string;
  listModules(): readonly LifecycleDescriptor[];
  listAdapters(): readonly AdapterInfo[];
  latestRun(): RunResult | undefined;
}

/** Exposes the framework to an AI agent runtime. The core never holds a model, vendor or prompt. */
export interface AgentToolset {
  attach(host: AgentHost): void | Promise<void>;
  detach?(): void | Promise<void>;
}

export interface PortMap {
  reporter: Reporter;
  notifier: Notifier;
  secrets: SecretsProvider;
  ci: CiContextProvider;
  'artifact-store': ArtifactStore;
  agent: AgentToolset;
}
export type PortKind = keyof PortMap;
export const PORT_KINDS = [
  'reporter',
  'notifier',
  'secrets',
  'ci',
  'artifact-store',
  'agent',
] as const satisfies readonly PortKind[];

/** What an adapter receives when it is created for a run. */
export interface AdapterContext {
  config: FrameworkConfig;
  /** `adapters.<name>.options` from client config. */
  options: Readonly<Record<string, unknown>>;
  /** Resolved secrets; adapters read credentials here, never from config files. */
  secrets: SecretsProvider;
  log: Logger;
}

export interface AdapterDescriptor<K extends PortKind = PortKind> extends LifecycleDescriptor {
  readonly kind: K;
  create(context: AdapterContext): PortMap[K];
}

export type AdapterInfo = Omit<AdapterDescriptor, 'create'>;
