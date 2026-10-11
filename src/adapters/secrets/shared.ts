import { execFile } from 'node:child_process';
import { FrameworkError, type SecretsProvider } from '@core';

/**
 * Shared plumbing for secrets adapters (#32). Every provider follows the same contract:
 * - only keys listed in `options.map` are fetched (least privilege, SEC-005); others fall through
 *   to the next provider and finally to the environment, so CI secrets keep working;
 * - each key is fetched once per process and cached;
 * - values never appear in errors or logs.
 */
export type Fetch = (ref: string, key: string) => Promise<string | undefined>;

/** `options.map`: secret key (e.g. AUTH_ADMIN_PASSWORD) → provider reference. */
export function secretMap(
  adapter: string,
  options: Readonly<Record<string, unknown>>,
): Record<string, string> {
  const map = options.map;
  const valid =
    map &&
    typeof map === 'object' &&
    !Array.isArray(map) &&
    Object.entries(map).every(([k, v]) => /^[A-Z][A-Z0-9_]*$/.test(k) && typeof v === 'string' && v.trim());
  if (!valid || !Object.keys(map).length)
    throw new FrameworkError(
      `Secrets adapter "${adapter}" needs options.map: { SECRET_KEY: '<reference>' } (upper-case keys)`,
      'SECRETS_INVALID_OPTIONS',
    );
  return map as Record<string, string>;
}

/** A provider that answers mapped keys through `fetch` and leaves the rest to the chain. */
export function mappedSecrets(
  adapter: string,
  options: Readonly<Record<string, unknown>>,
  fetch: Fetch,
  validateRef: (ref: string) => boolean = () => true,
): SecretsProvider {
  const map = secretMap(adapter, options);
  const bad = Object.entries(map).filter(([, ref]) => !validateRef(ref));
  if (bad.length)
    throw new FrameworkError(
      `Secrets adapter "${adapter}" has invalid reference(s) for ${bad.map(([k]) => k).join(', ')}`,
      'SECRETS_INVALID_OPTIONS',
    );
  const cache = new Map<string, Promise<string | undefined>>();
  return {
    get(key) {
      const ref = map[key];
      if (ref === undefined) return undefined;
      if (!cache.has(key)) {
        const pending = fetch(ref, key);
        // A failed read is not cached, so a fixed login or network can be retried in the same run.
        pending.catch(() => cache.delete(key));
        cache.set(key, pending);
      }
      return cache.get(key);
    },
  };
}

/** Drops the single line break CLIs append; inner whitespace is part of the secret. */
export const chomp = (s: string): string => s.replace(/\r?\n$/, '');

/** First stderr line, bounded: enough to diagnose a login or permission problem, never the value. */
const reason = (stderr: string) =>
  stderr
    .split('\n')
    .find((l) => l.trim())
    ?.trim()
    .slice(0, 200) ?? '';

/**
 * Runs a provider CLI without a shell (no injection through references) and returns stdout.
 * Missing tools and failures raise FrameworkError naming the key, never the value.
 */
export function runCli(
  tool: string,
  args: string[],
  {
    adapter,
    key,
    install,
    timeoutMs = 20_000,
  }: { adapter: string; key: string; install: string; timeoutMs?: number },
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      tool,
      args,
      { timeout: timeoutMs, maxBuffer: 1024 * 1024, windowsHide: true, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (!error) return resolve(stdout);
        const code = (error as NodeJS.ErrnoException).code;
        reject(
          code === 'ENOENT'
            ? new FrameworkError(
                `Secrets adapter "${adapter}" needs the ${tool} CLI on PATH (${install})`,
                'SECRETS_TOOL_MISSING',
              )
            : new FrameworkError(
                `Secrets adapter "${adapter}" could not read ${key}: ${error.killed ? `timed out after ${timeoutMs} ms` : reason(stderr) || `${tool} exited with ${error.code}`}`,
                'SECRETS_READ_FAILED',
              ),
        );
      },
    );
  });
}

/** Reads one field of a JSON secret ("ref#field"); a plain secret is returned whole. */
export function pickField(adapter: string, key: string, raw: string, field: string | undefined): string {
  if (!field) return raw;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new FrameworkError(
      `Secrets adapter "${adapter}": ${key} asks for field "${field}" but the secret is not JSON`,
      'SECRETS_READ_FAILED',
    );
  }
  const value = (parsed as Record<string, unknown> | null)?.[field];
  if (value === undefined || value === null)
    throw new FrameworkError(
      `Secrets adapter "${adapter}": ${key} has no field "${field}"`,
      'SECRETS_NOT_FOUND',
    );
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Splits "ref#field" into its parts. */
export const splitRef = (ref: string): [string, string | undefined] => {
  const i = ref.lastIndexOf('#');
  return i < 0 ? [ref, undefined] : [ref.slice(0, i), ref.slice(i + 1) || undefined];
};

export const optString = (options: Readonly<Record<string, unknown>>, name: string): string | undefined =>
  typeof options[name] === 'string' && (options[name] as string).trim()
    ? (options[name] as string)
    : undefined;
