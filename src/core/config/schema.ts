import { z } from 'zod';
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

/** Per-module switches and free-form module options. */
export const moduleSettingsSchema = z.looseObject({ enabled: z.boolean().default(true) });

/** Turns an adapter on for this client and passes it options. Credentials belong in secrets, not here. */
export const adapterSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  options: z.record(z.string(), z.unknown()).default({}),
});

export const settingsSchema = z.object({
  web: webSettingsSchema.optional(),
  api: apiSettingsSchema.optional(),
  modules: z.record(z.string(), moduleSettingsSchema).default({}),
  /** Keyed by adapter name; only listed adapters take part in a run. */
  adapters: z.record(z.string(), adapterSettingsSchema).default({}),
});

export const frameworkConfigSchema = settingsSchema.extend({
  client: z.string().min(1),
  env: z.string().min(1),
});

export type FrameworkSettings = z.input<typeof settingsSchema>;
export type FrameworkConfig = z.output<typeof frameworkConfigSchema>;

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
