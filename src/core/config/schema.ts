import { z } from 'zod';
import { isValidRange } from '../lifecycle/semver';
import { lensSettingsSchema } from '../lenses';
import { runPolicySchema } from '../run-policy';
import type { DeepPartial } from '../util/merge';

export const webSettingsSchema = z.object({
  baseUrl: z.url(),
  headless: z.boolean().default(true),
  defaultTimeoutMs: z.number().int().positive().default(10_000),
});

export const apiSettingsSchema = z.object({
  baseUrl: z.url(),
  timeoutMs: z.number().int().positive().default(15_000),
  headers: z.record(z.string(), z.string()).default({}),
});

/**
 * Per-module switches and free-form module options.
 * `version` pins the client to a semver range of the module, so an upgrade outside it fails loudly.
 */
export const moduleSettingsSchema = z.looseObject({
  enabled: z.boolean().default(true),
  version: z.string().refine(isValidRange, 'must be a semver range, e.g. ^1.0.0').optional(),
});

/** Turns an adapter on for this client and passes it options. Credentials belong in secrets, not here. */
export const adapterSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  options: z.record(z.string(), z.unknown()).default({}),
});

/**
 * Waste controls. Defaults are the lean profile: spend compute, storage and agent tokens
 * only where a failure needs explaining.
 */
export const sustainabilitySettingsSchema = z.object({
  /** Stop the run after this many failures (0 = never). Applied in CI only. */
  maxFailures: z.number().int().nonnegative().default(10),
  /** Retries per failed test in CI. Local runs never retry. */
  retries: z.number().int().min(0).max(3).default(1),
  /** Trace and screenshot capture. Video is opt-in: the trace already holds the same evidence. */
  artifacts: z.enum(['off', 'on-failure', 'always']).default('on-failure'),
  video: z.boolean().default(false),
  /** Exclude tests tagged @quarantine (known flaky) unless RUN_QUARANTINE=true. */
  skipQuarantined: z.boolean().default(true),
  /**
   * Usage budgets (#226), reported in every run summary: warning at 80%, local fallback suggested
   * at 100%. CI minutes per month come from local run history.
   */
  budgets: z
    .object({
      runMinutes: z.number().positive().optional(),
      apiCallsPerRun: z.number().int().positive().optional(),
      ciMinutesPerMonth: z.number().positive().optional(),
    })
    .default({}),
  /** Limits for the compact summary written for agents and chat notifications. */
  agentSummary: z
    .object({
      maxFailures: z.number().int().positive().default(10),
      maxErrorChars: z.number().int().positive().default(600),
    })
    .default({ maxFailures: 10, maxErrorChars: 600 }),
});

/**
 * A further product in a client's portfolio (#472): its kind, its address in this environment and
 * the business domains whose tests run against it. `web` and `api` stay the default system.
 */
export const systemSettingsSchema = z.object({
  kind: z.enum(['web', 'api']),
  /** Absent where the product does not run in this environment: its domains are then not run. */
  baseUrl: z.url().optional(),
  domains: z.array(z.string().regex(/^[a-z][a-z0-9-]*$/)).min(1),
  /** The test-id attribute this product's markup uses, when it differs from the web module's (#608). */
  testIdAttribute: z.string().min(1).optional(),
});

export const settingsSchema = z.object({
  web: webSettingsSchema.optional(),
  api: apiSettingsSchema.optional(),
  /** Further systems under test, keyed by name; their domains run against them (#472). */
  systems: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), systemSettingsSchema).default({}),
  modules: z.record(z.string(), moduleSettingsSchema).default({}),
  /** Keyed by adapter name; only listed adapters take part in a run. */
  adapters: z.record(z.string(), adapterSettingsSchema).default({}),
  sustainability: sustainabilitySettingsSchema.default(sustainabilitySettingsSchema.parse({})),
  /** Per trigger: which tags run and on which target; overlays DEFAULT_RUN_POLICY (#80). */
  runPolicy: runPolicySchema.optional(),
  /** Non-functional lenses over journeys, keyed by lens name (#74). */
  lenses: z.record(z.string(), lensSettingsSchema).default({}),
});

export const frameworkConfigSchema = settingsSchema.extend({
  client: z.string().min(1),
  env: z.string().min(1),
});

export type FrameworkSettings = z.input<typeof settingsSchema>;
export type FrameworkConfig = z.output<typeof frameworkConfigSchema>;
export type SustainabilitySettings = z.output<typeof sustainabilitySettingsSchema>;

export interface ClientConfig {
  /** Must match the folder name under `clients/`. */
  name: string;
  /** Applied to every environment. */
  defaults?: DeepPartial<FrameworkSettings>;
  /** Keyed by TEST_ENV (dev, staging, prod, ...). */
  environments: Record<string, DeepPartial<FrameworkSettings>>;
}

/** Typing helper for `clients/<name>/client.config.ts`. */
export const defineClientConfig = (config: ClientConfig): ClientConfig => config;
