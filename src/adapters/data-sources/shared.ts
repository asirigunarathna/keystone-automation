import { FrameworkError } from '@core';

/**
 * Shared rules for data-source adapters (#118): tests verify what the system stored, so sessions
 * are read-only unless a client opts in (options.allowWrites) — and never against production.
 */
const READ = /^\s*(select|with|show|explain|values)\b/i;

export function guardStatement(adapter: string, statement: string, allowWrites: boolean): void {
  if (allowWrites) return;
  // One statement only, and a reading one: a test checks data, it never changes it by accident.
  const single = statement.trim().replace(/;\s*$/, '');
  if (single.includes(';') || !READ.test(single))
    throw new FrameworkError(
      `${adapter}: only single read statements run (SELECT/WITH); set options.allowWrites to change data`,
      'DATA_WRITE_REFUSED',
    );
}

export function sourcesOf(
  adapter: string,
  options: Readonly<Record<string, unknown>>,
): Record<string, string> {
  const sources = options.sources;
  if (!sources || typeof sources !== 'object' || Array.isArray(sources) || !Object.keys(sources).length)
    throw new FrameworkError(
      `Data-source adapter "${adapter}" needs options.sources: { <name>: '<SECRET_KEY holding the connection URL>' }`,
      'DATA_INVALID_OPTIONS',
    );
  return sources as Record<string, string>;
}

/** Loads an optional driver the client installs only when it checks that kind of store. */
export async function driver<T>(adapter: string, pkg: string): Promise<T> {
  try {
    return (await import(pkg)) as T;
  } catch {
    throw new FrameworkError(
      `${adapter} needs the ${pkg} driver: npm install --save-dev ${pkg}`,
      'DATA_DRIVER_MISSING',
    );
  }
}

export async function connectionUrl(
  adapter: string,
  secrets: { get(k: string): string | undefined | Promise<string | undefined> },
  key: string,
): Promise<string> {
  const url = await secrets.get(key);
  if (!url)
    throw new FrameworkError(
      `${adapter}: the secret ${key} (connection URL) is not set`,
      'DATA_AUTH_MISSING',
    );
  return url;
}
