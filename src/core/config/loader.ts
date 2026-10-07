import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { FrameworkError } from '../errors';
import { deepMerge } from '../util/merge';
import { frameworkConfigSchema, type ClientConfig, type FrameworkConfig } from './schema';

export const PROJECT_ROOT = path.resolve(__dirname, '../../..');
export const CLIENTS_DIR = path.join(PROJECT_ROOT, 'clients');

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

  const client = process.env.CLIENT || defaultClient();
  const env = process.env.TEST_ENV || 'dev';
  const clientDir = path.join(CLIENTS_DIR, client);
  if (!fs.existsSync(clientDir)) {
    throw new FrameworkError(
      `Unknown client "${client}": no folder at clients/${client}`,
      'CONFIG_UNKNOWN_CLIENT',
    );
  }

  // Client-specific secrets first so they win over the shared root .env; real env vars win over both.
  for (const file of [path.join(clientDir, `.env.${env}`), path.join(PROJECT_ROOT, '.env')]) {
    if (fs.existsSync(file)) dotenv.config({ path: file, quiet: true });
  }

  const clientConfig = loadClientConfig(clientDir);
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

/** Test-only: forget the resolved config so the next call re-reads env and files. */
export function resetConfigCache(): void {
  cached = undefined;
}
