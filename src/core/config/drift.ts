import type { FrameworkConfig } from './schema';

/**
 * Environment drift (#263): client.config.ts stays the one source of environment settings; this
 * checks it for the mistakes that make a run test the wrong system or leak credentials. Pure: it
 * compares resolved configs, it never calls the systems.
 */
export interface DriftFinding {
  level: 'error' | 'warn';
  rule: 'invalid' | 'shared-url' | 'secret-in-config';
  envs: string[];
  /** Dotted settings path, e.g. web.baseUrl. */
  path?: string;
  message: string;
}

type Tree = Record<string, unknown>;

/** Every string leaf with its dotted path. */
function leaves(value: unknown, prefix = ''): [string, string][] {
  if (typeof value === 'string') return [[prefix, value]];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value as Tree).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}

const URL_KEY = /(url|endpoint|host)$/i;
const SECRET_KEY = /(password|passwd|secret|token|api[-_]?key|access[-_]?key|private[-_]?key)$/i;
// Placeholders and references are not secrets: op://…, <…>, ${…}, ****.
const PLACEHOLDER = /^(op:\/\/|<|\$\{|\*+$)|^$/;

/** Configured values per environment for one path, explicitly set in that environment's own block. */
const explicit = (raw: Record<string, Tree>, env: string, path: string) =>
  leaves(raw[env] ?? {}).some(([p]) => p === path);

/**
 * Findings for a client's environments:
 * - invalid: an environment that does not resolve to a valid configuration;
 * - shared-url: two environments resolve a URL setting to the same value although at least one of
 *   them sets it itself (a copied block, or an environment silently inheriting another's system);
 * - secret-in-config: a value under a credential-like key that is not a reference or placeholder
 *   (credentials belong in the secrets chain, #32).
 */
export function environmentDrift(
  environments: Record<string, { config?: FrameworkConfig; error?: string }>,
  rawEnvironments: Record<string, Tree> = {},
  defaults: Tree = {},
): DriftFinding[] {
  const findings: DriftFinding[] = [];
  const valid = Object.entries(environments).flatMap(([env, r]) =>
    r.config ? [[env, r.config] as const] : [],
  );
  for (const [env, r] of Object.entries(environments))
    if (r.error)
      findings.push({
        level: 'error',
        rule: 'invalid',
        envs: [env],
        // The reason and where: zod puts the path on the line after the reason.
        message: `${env} does not resolve: ${r.error
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 2)
          .join(' ')}`,
      });

  const byPath = new Map<string, Map<string, string[]>>();
  for (const [env, config] of valid)
    for (const [path, value] of leaves(config))
      if (URL_KEY.test(path)) {
        const values = byPath.get(path) ?? new Map<string, string[]>();
        values.set(value, [...(values.get(value) ?? []), env]);
        byPath.set(path, values);
      }
  for (const [path, values] of byPath)
    for (const [value, envs] of values)
      if (envs.length > 1 && envs.some((e) => explicit(rawEnvironments, e, path)))
        findings.push({
          level: 'error',
          rule: 'shared-url',
          envs: envs.sort((a, b) => a.localeCompare(b, 'en')),
          path,
          message: `${envs.join(' and ')} resolve ${path} to the same ${value}`,
        });

  const sources: [string, Tree][] = [['defaults', defaults], ...Object.entries(rawEnvironments)];
  for (const [where, tree] of sources)
    for (const [path, value] of leaves(tree))
      // A secrets adapter's map holds references (where a secret lives), never values (#32).
      if (
        SECRET_KEY.test(path.split('.').at(-1) ?? '') &&
        !PLACEHOLDER.test(value.trim()) &&
        !/^adapters\.[^.]+\.options\.map\./.test(path)
      )
        findings.push({
          level: 'error',
          rule: 'secret-in-config',
          envs: [where],
          path,
          message: `${where} sets ${path} in client.config.ts; read it from the secrets chain instead`,
        });
  return findings;
}

/** Secret keys an environment fetches from a vault: the keys mapped by its enabled secrets adapters. */
export function secretKeysFor(
  config: Pick<FrameworkConfig, 'adapters'>,
  secretsAdapters: string[],
): string[] {
  return [
    ...new Set(
      Object.entries(config.adapters)
        .filter(([name, a]) => a.enabled !== false && secretsAdapters.includes(name))
        .flatMap(([, a]) => Object.keys((a.options?.map as Record<string, unknown> | undefined) ?? {})),
    ),
  ].sort((a, b) => a.localeCompare(b, 'en'));
}
