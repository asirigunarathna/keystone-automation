import type { FrameworkConfig } from './schema';

/**
 * Product portfolios (#472): which further systems a client tests, and which test files belong to
 * them. Pure helpers the runner uses to give each system its own projects.
 */
export interface SystemUnderTest {
  name: string;
  kind: 'web' | 'api';
  baseUrl: string;
  domains: string[];
  testIdAttribute?: string;
}

/** The client's further systems of one kind that run in this environment (have an address), in name order. */
export const systemsOf = (config: Pick<FrameworkConfig, 'systems'>, kind: 'web' | 'api'): SystemUnderTest[] =>
  Object.entries(config.systems ?? {})
    .filter(([, s]) => s.kind === kind && s.baseUrl)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, s]) => ({
      name,
      kind: s.kind,
      baseUrl: s.baseUrl!,
      domains: s.domains,
      ...(s.testIdAttribute ? { testIdAttribute: s.testIdAttribute } : {}),
    }));

/** Every domain a further system owns, whether or not the system runs in this environment. */
export const systemDomains = (config: Pick<FrameworkConfig, 'systems'>, kind: 'web' | 'api'): string[] =>
  Object.values(config.systems ?? {})
    .filter((s) => s.kind === kind)
    .flatMap((s) => s.domains);

/** Spec files of the given domains for one layer folder (web or api). */
export const domainSpecs = (domains: readonly string[], layer: 'web' | 'api'): string[] =>
  domains.map((d) => `**/domains/${d}/tests/${layer}/**/*.spec.ts`);
