import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { FrameworkError } from '../errors';
import { deepMerge } from '../util/merge';
import { frameworkConfigSchema, type ClientConfig, type FrameworkConfig } from './schema';

/**
 * The project the tests run in: the Keystone repo, or a client framework that installs Keystone as
 * a package (ADR 0015), where the working directory is the project. KEYSTONE_ROOT overrides both.
 */
export const PROJECT_ROOT = process.env.KEYSTONE_ROOT
  ? path.resolve(process.env.KEYSTONE_ROOT)
  : __dirname.includes(`${path.sep}node_modules${path.sep}`)
    ? process.cwd()
    : path.resolve(__dirname, '../../..');
export const CLIENTS_DIR = path.join(PROJECT_ROOT, 'clients');

/** A client framework keeps its workspace at the project root; the Keystone repo under clients/<name>. */
export const SINGLE_CLIENT = fs.existsSync(path.join(PROJECT_ROOT, 'client.config.ts'));

/** Where a client's workspace (config, domains, baselines, recordings) lives. */
export const clientRoot = (client: string): string =>
  SINGLE_CLIENT ? PROJECT_ROOT : path.join(CLIENTS_DIR, client);

let cached: FrameworkConfig | undefined;

/** Values from process env that override any file-based config. */
function processEnvOverrides(): Record<string, unknown> {
  const web: Record<string, unknown> = {};
  const api: Record<string, unknown> = {};
  if (process.env.WEB_BASE_URL) web.baseUrl = process.env.WEB_BASE_URL;
  if (process.env.HEADLESS) web.headless = process.env.HEADLESS !== 'false';
  if (process.env.API_BASE_URL) api.baseUrl = process.env.API_BASE_URL;
  return { web: Object.keys(web).length ? web : undefined, api: Object.keys(api).length ? api : undefined };
}

/** The only client folder when there is exactly one (an exported client repo), otherwise "demo". */
function defaultClient(): string {
  const clients = fs.existsSync(CLIENTS_DIR)
    ? fs
        .readdirSync(CLIENTS_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
        .map((d) => d.name)
    : [];
  return clients.length === 1 ? clients[0]! : 'demo';
}

function loadClientConfig(clientDir: string): ClientConfig {
  const file = path.join(clientDir, 'client.config.ts');
  if (!fs.existsSync(file)) {
    throw new FrameworkError(`Missing ${path.relative(PROJECT_ROOT, file)}`, 'CONFIG_MISSING_CLIENT_FILE');
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const loaded = require(file) as { default?: ClientConfig };
  if (!loaded.default) {
    throw new FrameworkError(
      `${file} must default-export defineClientConfig(...)`,
      'CONFIG_INVALID_CLIENT_FILE',
    );
  }
  return loaded.default;
}

/**
 * Resolves configuration with precedence (lowest → highest):
 * client defaults → client environment → process env (incl. .env files).
 */
export function loadConfig(): FrameworkConfig {
  if (cached) return cached;

  const env = process.env.TEST_ENV || 'dev';
  const requested = process.env.CLIENT || (SINGLE_CLIENT ? '' : defaultClient());
  const clientDir = SINGLE_CLIENT ? PROJECT_ROOT : path.join(CLIENTS_DIR, requested);
  if (!fs.existsSync(clientDir)) {
    throw new FrameworkError(
      `Unknown client "${requested}": no folder at clients/${requested}`,
      'CONFIG_UNKNOWN_CLIENT',
    );
  }

  // Client-specific secrets first so they win over the shared root .env; real env vars win over both.
  for (const file of [path.join(clientDir, `.env.${env}`), path.join(PROJECT_ROOT, '.env')]) {
    if (fs.existsSync(file)) dotenv.config({ path: file, quiet: true });
  }

  const clientConfig = loadClientConfig(clientDir);
  // A client framework names itself in its config; the Keystone repo selects a client folder.
  const client = SINGLE_CLIENT ? clientConfig.name : requested;
  const envSettings = clientConfig.environments[env];
  if (!envSettings) {
    const known = Object.keys(clientConfig.environments).join(', ');
    throw new FrameworkError(
      `Client "${client}" has no environment "${env}" (known: ${known})`,
      'CONFIG_UNKNOWN_ENV',
    );
  }

  const merged = deepMerge(
    deepMerge({ ...(clientConfig.defaults ?? {}) } as Record<string, unknown>, envSettings),
    processEnvOverrides(),
  );
  const parsed = frameworkConfigSchema.safeParse({ ...merged, client, env });
  if (!parsed.success) {
    throw new FrameworkError(
      `Invalid configuration for ${client}/${env}:\n${z.prettifyError(parsed.error)}`,
      'CONFIG_INVALID',
    );
  }
  cached = Object.freeze(parsed.data);
  return cached;
}

/**
 * The client's own file and every environment it declares, resolved from files only (no process
 * env overrides): what the drift check compares (#263). Environments that fail validation carry
 * the reason instead of a config.
 */
export function loadClientEnvironments(): {
  client: string;
  file: ClientConfig;
  environments: Record<string, { config?: FrameworkConfig; error?: string }>;
} {
  const requested = process.env.CLIENT || (SINGLE_CLIENT ? '' : defaultClient());
  const clientDir = SINGLE_CLIENT ? PROJECT_ROOT : path.join(CLIENTS_DIR, requested);
  if (!fs.existsSync(clientDir))
    throw new FrameworkError(
      `Unknown client "${requested}": no folder at clients/${requested}`,
      'CONFIG_UNKNOWN_CLIENT',
    );
  const file = loadClientConfig(clientDir);
  const client = SINGLE_CLIENT ? file.name : requested;
  const environments = Object.fromEntries(
    Object.entries(file.environments).map(([env, settings]) => {
      const merged = deepMerge({ ...(file.defaults ?? {}) } as Record<string, unknown>, settings);
      const parsed = frameworkConfigSchema.safeParse({ ...merged, client, env });
      return [env, parsed.success ? { config: parsed.data } : { error: z.prettifyError(parsed.error) }];
    }),
  );
  return { client, file, environments };
}

/** Test-only: forget the resolved config so the next call re-reads env and files. */
export function resetConfigCache(): void {
  cached = undefined;
}
