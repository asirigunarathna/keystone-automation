import type { FrameworkConfig } from './schema';

/**
 * Placeholder environments (#638): a client scaffolds environments with reserved example addresses
 * until it knows the real ones. Those hosts can never resolve (RFC 2606, RFC 6761), so a live test
 * against them proves nothing about the product: it is not run, with the reason, instead of failing as
 * an "environment" failure that buries the real results. Pure: it never calls the systems.
 */
const RESERVED = [/(^|\.)example\.(com|net|org)$/, /\.(example|test|invalid)$/, /^(example|test|invalid)$/];

/** Whether a URL points at a reserved placeholder host. Unparseable URLs are not placeholders. */
export function isPlaceholderHost(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return RESERVED.some((r) => r.test(host));
  } catch {
    return false;
  }
}

/** What a project's tests talk to: its own base URLs, else the environment's web or API address. */
export function projectTargets(
  project: { name: string; use: Record<string, unknown> },
  config: Pick<FrameworkConfig, 'web' | 'api'>,
): string[] {
  const own = [project.use.baseURL, project.use.apiBaseUrl].filter((u): u is string => typeof u === 'string');
  if (own.length) return own;
  if (/^api/.test(project.name)) return config.api?.baseUrl ? [config.api.baseUrl] : [];
  if (/^(web|mobile)/.test(project.name)) return config.web?.baseUrl ? [config.web.baseUrl] : [];
  return [];
}

/** Why a project's tests cannot run in this environment, or null when its targets are real. */
export function environmentNotConfigured(
  project: { name: string; use: Record<string, unknown> },
  config: Pick<FrameworkConfig, 'web' | 'api' | 'env'>,
): string | null {
  const placeholder = projectTargets(project, config).find(isPlaceholderHost);
  if (!placeholder) return null;
  return (
    `Not run: environment "${config.env}" is not configured — ${placeholder} is a reserved placeholder ` +
    `host (RFC 2606) that can never answer. Set its real address in client.config.ts, or run another ` +
    `environment (e.g. TEST_ENV=local).`
  );
}
