import { z } from 'zod';
import { FrameworkError, type FrameworkConfig } from '@core';
import { webModule } from './module';

/**
 * Options under `modules.web` in client config. The module owns this schema, so new options never
 * touch the core config schema; unknown keys are rejected so typos fail before any test runs.
 */
export const webModuleOptionsSchema = z.strictObject({
  enabled: z.boolean().default(true),
  /** Version pin, validated and enforced by the core registry. */
  version: z.string().optional(),
  /** Budget for `openPage` to reach its ready indicator; recorded on the `web.page-ready` metric. */
  pageReadyBudgetMs: z.number().int().positive().optional(),
  /** Attach the page DOM to failed tests that opened a page, for triage by people and agents. */
  captureDomOnFailure: z.boolean().default(true),
  /** The attribute agreed with the client's developers for getByTestId (locator tier 1, #108). */
  testIdAttribute: z.string().min(1).default('data-testid'),
});

export type WebModuleOptions = z.output<typeof webModuleOptionsSchema>;
export type WebSettings = NonNullable<FrameworkConfig['web']>;

export interface ResolvedWebConfig {
  settings: WebSettings;
  options: WebModuleOptions;
}

/** Resolves and validates everything the web module reads from client config. */
export function resolveWebConfig(config: FrameworkConfig): ResolvedWebConfig {
  if (!config.web) {
    throw new FrameworkError(`Client "${config.client}" has no web settings`, 'WEB_NOT_CONFIGURED');
  }
  const parsed = webModuleOptionsSchema.safeParse(config.modules[webModule.name] ?? {});
  if (!parsed.success) {
    throw new FrameworkError(
      `Invalid modules.${webModule.name} options for ${config.client}/${config.env}:\n${z.prettifyError(parsed.error)}`,
      'WEB_INVALID_OPTIONS',
    );
  }
  return { settings: config.web, options: parsed.data };
}
