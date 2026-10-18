export { CORE_API_VERSION } from './version';

export { FrameworkError } from './errors';
export {
  SUITE_TAGS,
  CONTROL_TAGS,
  TAG_PREFIXES,
  TECHNIQUE_FAMILIES,
  tagProblems,
  assertValidTags,
  type TagPrefix,
  type TagProblem,
  type TechniqueFamily,
} from './tags';
export {
  knownFailureSchema,
  knownFailuresFileSchema,
  loadKnownFailures,
  matchKnownFailure,
  type KnownFailure,
} from './known-failures';
export {
  RULE_AREAS,
  RULE_LEVELS,
  ENFORCEMENT_KINDS,
  PROFILE_FACTS,
  RULES_DIR,
  ruleSchema,
  loadRules,
  rulesFor,
  type Rule,
  type RuleArea,
  type ProfileFact,
} from './rules';
export {
  KPI_FAMILIES,
  KPI_PHASES,
  KPI_SOURCES,
  KPIS_FILE,
  kpiSchema,
  loadKpis,
  type Kpi,
  type KpiFamily,
  type KpiPhase,
} from './kpis';
export {
  RUN_TRIGGERS,
  RUN_TARGETS,
  DEFAULT_RUN_POLICY,
  isMonitorRun,
  resolveRunPolicy,
  type RunPolicy,
  type RunPolicyEntry,
  type RunTarget,
  type ResolvedRun,
} from './run-policy';
export {
  lensSettingsSchema,
  registerLens,
  listLenses,
  enabledLenses,
  type Lens,
  type LensContext,
  type LensFinding,
  type LensSettings,
} from './lenses';
export {
  FAILURE_CATEGORIES,
  classifyFailure,
  failureSignature,
  failureKbEntrySchema,
  loadFailureKb,
  knownFix,
  type FailureCategory,
  type FailureInput,
  type FailureKbEntry,
} from './failures';
export { createLogger, type Logger, type LogLevel } from './logger';
export { deepMerge, type DeepPartial } from './util/merge';
export {
  defineClientConfig,
  type ClientConfig,
  type FrameworkConfig,
  type FrameworkSettings,
  type SustainabilitySettings,
} from './config/schema';
export {
  loadConfig,
  loadClientEnvironments,
  resetConfigCache,
  PROJECT_ROOT,
  CLIENTS_DIR,
  SINGLE_CLIENT,
  clientRoot,
} from './config/loader';
export { environmentDrift, secretKeysFor, type DriftFinding } from './config/drift';
export { environmentNotConfigured, isPlaceholderHost, projectTargets } from './config/placeholder';
export { domainSpecs, systemDomains, systemsOf, type SystemUnderTest } from './config/systems';
export {
  LICENCE_PREFIX,
  LICENCE_WARN_DAYS,
  LICENCE_GRACE_DAYS,
  encodeLicence,
  licenceSigningInput,
  verifyLicence,
  type LicencePayload,
  type LicenceState,
  type LicenceVerdict,
} from './licence';
export { LIFECYCLE_STATUSES, type LifecycleDescriptor, type LifecycleStatus } from './lifecycle/descriptor';
export { MODULE_STATUSES, type ModuleDescriptor, type ModuleStatus } from './module/contract';
export { defineModule, useModule, listModules } from './module/registry';
export {
  RESULTS_SCHEMA_VERSION,
  CASE_STATUSES,
  RUN_STATUSES,
  ARTIFACT_KINDS,
  runResultSchema,
  caseResultSchema,
  summarize,
  isFlaky,
  isOverBudget,
  type Artifact,
  type ArtifactKind,
  type CaseResult,
  type CaseStatus,
  type CiContext,
  type Diagnostic,
  type ErrorInfo,
  type Metric,
  type RunResult,
  type RunStatus,
  type RunSummary,
  type StepResult,
  type SuiteRef,
  type SuiteResult,
} from './results/model';
export {
  CONFORMANCE_CHECKS,
  ENGINE_SERVICES,
  PARITY_LEVELS,
  SCENARIO,
  assessConformance,
  scenarioCases,
  type ConformanceCheck,
  type ConformanceReport,
  type ParityLevel,
  type ScenarioCases,
} from './engine/conformance';
export { attachMetric, METRIC_CONTENT_TYPE } from './results/metrics';
export {
  PORT_KINDS,
  TICKET_TYPES,
  type AdapterContext,
  type AdapterDescriptor,
  type AdapterInfo,
  type AgentHost,
  type AgentToolset,
  type ArtifactStore,
  type BrowserSessionRequest,
  type CiContextProvider,
  type CloudCredentials,
  type DataRow,
  type DataSession,
  type DataSourceProvider,
  type DeviceCloud,
  type MailMessage,
  type Mailbox,
  type NativeSessionRequest,
  type Notifier,
  type PortKind,
  type PortMap,
  type Reporter,
  type RunStart,
  type SecretsProvider,
  type DefectDraft,
  type Ticket,
  type TicketType,
  type Tracker,
} from './ports/contracts';
export {
  defineAdapter,
  useAdapter,
  listAdapters,
  resolveAdapters,
  resolveSecrets,
  envSecrets,
  type ResolvedAdapter,
} from './ports/registry';
export {
  RUN_PHASES,
  Run,
  createRun,
  openRun,
  type CreateRunOptions,
  type RunAdapters,
  type RunPhase,
} from './run/lifecycle';
