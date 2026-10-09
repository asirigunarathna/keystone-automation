import { z } from 'zod';
import { FrameworkError, type FrameworkConfig } from '@core';
import { apiLayersModule } from './module';

/** Options under `modules['api-layers']`; specs can differ per environment like any setting. */
export const apiLayersOptionsSchema = z.strictObject({
  enabled: z.boolean().default(true),
  version: z.string().optional(),
  /** OpenAPI documents by name: where to fetch them and, optionally, where the API is served. */
  specs: z
    .record(
      z.string().regex(/^[a-z][a-z0-9-]*$/),
      z.strictObject({
        url: z.string().min(1),
        /** Base URL of the API; defaults to the spec's first server resolved against the spec URL. */
        baseUrl: z.url().optional(),
        headers: z.record(z.string(), z.string()).default({}),
        /** Overrides the module-wide allowWrites for this API only. */
        allowWrites: z.boolean().optional(),
      }),
    )
    .default({}),
  /** Execute write operations (POST, PUT, PATCH, DELETE). Off by default; never enable for production. */
  allowWrites: z.boolean().default(false),
  /** L0: auto = discovery when the spec changed or nothing is known yet, otherwise guard. */
  stabilityMode: z.enum(['auto', 'sweep', 'discovery', 'guard']).default('auto'),
  /** Re-fetch a cached spec after this long. */
  maxSpecAgeMinutes: z.number().int().positive().default(10),
});
export type ApiLayersOptions = z.output<typeof apiLayersOptionsSchema>;

export function resolveApiLayersOptions(config: FrameworkConfig): ApiLayersOptions {
  const parsed = apiLayersOptionsSchema.safeParse(config.modules[apiLayersModule.name] ?? {});
  if (!parsed.success) {
    throw new FrameworkError(
      `Invalid modules.${apiLayersModule.name} options for ${config.client}/${config.env}:\n${z.prettifyError(parsed.error)}`,
      'API_LAYERS_INVALID_OPTIONS',
    );
  }
  return parsed.data;
}
