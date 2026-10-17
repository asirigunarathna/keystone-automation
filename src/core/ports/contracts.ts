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

/** One native or hybrid app session on a device cloud (Appium, ADR 0013). */
export interface NativeSessionRequest {
  platform: 'android' | 'ios';
  /** The cloud's device name, e.g. "Google Pixel 8" or "iPhone 15". */
  device: string;
  osVersion?: string;
  /** The app as the cloud stores it: bs://…, storage:filename=…, lt://… */
  app: string;
  build: string;
  name: string;
}

/** One remote browser for Playwright on a device cloud (#116). */
export interface BrowserSessionRequest {
  browser: 'chromium' | 'chrome' | 'edge' | 'firefox' | 'webkit';
  os?: string;
  osVersion?: string;
  build: string;
  name: string;
  /** Client Playwright version; clouds match their server to it. */
  playwrightVersion: string;
}

export interface CloudCredentials {
  username: string;
  accessKey: string;
}

/**
 * Real browsers and devices from a vendor (BrowserStack, Sauce Labs, LambdaTest). Pure: it builds
 * endpoints and capabilities; callers resolve credentials from secrets and open the sessions.
 */
export interface DeviceCloud {
  /** Secret keys holding the account name and access key, e.g. BROWSERSTACK_USERNAME. */
  readonly credentialKeys: { username: string; accessKey: string };
  /** Appium hub and W3C capabilities for a native or hybrid app session. */
  appium(
    request: NativeSessionRequest,
    credentials: CloudCredentials,
  ): { hub: string; capabilities: Record<string, unknown> };
  /** Playwright connect endpoint for a remote browser; absent when the cloud has no Playwright connect. */
  playwright?(request: BrowserSessionRequest, credentials: CloudCredentials): string;
  /** Script that records the outcome on the vendor dashboard, for WebDriver or Playwright sessions. */
  statusScript(runner: 'appium' | 'playwright', status: 'passed' | 'failed', reason: string): string;
}

/** One received email, as a test mailbox returns it (#260). */
export interface MailMessage {
  id: string;
  from: string;
  to: string[];
  subject: string;
  /** Plain-text body; HTML-only messages get their text content. */
  text: string;
  html?: string;
  /** ISO time the mailbox received it. */
  receivedAt: string;
}

/** A test mailbox: a local catcher (Mailpit) or a cloud inbox service (Mailosaur). */
export interface Mailbox {
  /** The address domain this mailbox receives for, e.g. example.test or <server>.mailosaur.net. */
  readonly domain: string;
  /** Messages to a recipient received at or after `since`, newest first, with their bodies. */
  messages(query: { to: string; since: Date }): Promise<MailMessage[]>;
  /** Deletes the recipient's messages, so the next test starts with an empty inbox. */
  clear(to: string): Promise<void>;
}

/** One row or document a data source returns. */
export type DataRow = Record<string, unknown>;

/** An open connection to one data store, for checking what the system stored (#118). */
export interface DataSession {
  /** SQL stores: one parameterised statement; read-only unless the adapter allows writes. */
  query?(statement: string, params?: unknown[]): Promise<DataRow[]>;
  /** Document stores: matching documents of a collection, bounded. */
  find?(
    collection: string,
    filter: Record<string, unknown>,
    options?: { limit?: number },
  ): Promise<DataRow[]>;
  close(): Promise<void>;
}

/** Databases a test may check, by source name (options.sources of the adapter). */
export interface DataSourceProvider {
  readonly sources: readonly string[];
  open(source: string): Promise<DataSession>;
}

/** The kinds of ticket a tracker holds, normalised across tools (#488). */
export const TICKET_TYPES = ['epic', 'story', 'task', 'bug', 'other'] as const;
export type TicketType = (typeof TICKET_TYPES)[number];

/** One ticket as any tracker returns it: Jira, Azure Boards, GitHub, GitLab, Gitea, Redmine, Linear. */
export interface Ticket {
  /** The tracker's own key: ACME-12, #34, 1207. */
  key: string;
  type: TicketType;
  title: string;
  /** The tracker's status name, as people read it. */
  status: string;
  /** False once the tracker considers it done, closed or resolved. */
  open: boolean;
  url: string;
  labels: string[];
  /** Key of the parent (epic or story) when the tracker links one. */
  parent?: string;
  updatedAt?: string;
  /** Plain-text body; trackers that store rich text return its text. */
  description?: string;
  /** The sprint or iteration it is planned in (a milestone on GitHub, GitLab and Gitea) (#553). */
  sprint?: string;
}

/** A defect Keystone files; the fingerprint keeps one ticket per defect across runs. */
export interface DefectDraft {
  title: string;
  /** Markdown: failing step, expected and actual, reproduce, evidence links. */
  body: string;
  /** Stable id of the defect (lower-case letters, digits, dashes), written into the ticket. */
  fingerprint: string;
  labels?: string[];
}

/** The client's tracker (#488): reads their tickets, files and comments on defects. */
export interface Tracker {
  /** Tickets updated at or after `since`, newest first, at most `limit` (default 100). */
  tickets(query?: { types?: readonly TicketType[]; since?: Date; limit?: number }): Promise<Ticket[]>;
  /** Files the defect, or returns the open ticket that already carries its fingerprint. */
  fileDefect(draft: DefectDraft): Promise<Ticket & { created: boolean }>;
  /** Adds a comment (new evidence, a re-verification) to a ticket. */
  comment(key: string, text: string): Promise<void>;
}

export interface PortMap {
  reporter: Reporter;
  notifier: Notifier;
  secrets: SecretsProvider;
  ci: CiContextProvider;
  'artifact-store': ArtifactStore;
  agent: AgentToolset;
  'device-cloud': DeviceCloud;
  mailbox: Mailbox;
  'data-source': DataSourceProvider;
  tracker: Tracker;
}
export type PortKind = keyof PortMap;
export const PORT_KINDS = [
  'reporter',
  'notifier',
  'secrets',
  'ci',
  'artifact-store',
  'agent',
  'device-cloud',
  'mailbox',
  'data-source',
  'tracker',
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
