import { z } from 'zod';
import { FrameworkError, type FrameworkConfig } from '@core';
import { apiModule } from './module';

/**
 * Options under `modules.api` in client config. The module owns this schema (like `modules.web`),
 * so new options never touch the core config schema; unknown keys are rejected.
 */
export const apiModuleOptionsSchema = z.strictObject({
  enabled: z.boolean().default(true),
  /** Version pin, validated and enforced by the core registry. */
  version: z.string().optional(),
  /** Budget per request; recorded on each `api.request:<METHOD> <path>` metric. */
  requestBudgetMs: z.number().int().positive().optional(),
  /** Attach the most recent request/response exchanges to failed tests, for triage. */
  captureOnFailure: z.boolean().default(true),
  /** Exchanges kept for that evidence; bounded so evidence stays small. */
  maxCapturedExchanges: z.number().int().min(1).max(50).default(5),
  /** Header names whose values never appear in evidence (case-insensitive). */
  redactHeaders: z
    .array(z.string())
    .default(['authorization', 'proxy-authorization', 'cookie', 'set-cookie', 'x-api-key']),
});

export type ApiModuleOptions = z.output<typeof apiModuleOptionsSchema>;
export type ApiSettings = NonNullable<FrameworkConfig['api']>;

export interface ResolvedApiConfig {
  settings: ApiSettings;
  options: ApiModuleOptions;
}

/** Resolves and validates everything the API module reads from client config. */
export function resolveApiConfig(config: FrameworkConfig): ResolvedApiConfig {
  if (!config.api) {
    throw new FrameworkError(`Client "${config.client}" has no api settings`, 'API_NOT_CONFIGURED');
  }
  const parsed = apiModuleOptionsSchema.safeParse(config.modules[apiModule.name] ?? {});
  if (!parsed.success) {
    throw new FrameworkError(
      `Invalid modules.${apiModule.name} options for ${config.client}/${config.env}:\n${z.prettifyError(parsed.error)}`,
      'API_INVALID_OPTIONS',
    );
  }
  return { settings: config.api, options: parsed.data };
}
