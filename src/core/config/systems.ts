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
}

/** The client's further systems of one kind, in name order. */
export const systemsOf = (config: Pick<FrameworkConfig, 'systems'>, kind: 'web' | 'api'): SystemUnderTest[] =>
  Object.entries(config.systems ?? {})
    .filter(([, s]) => s.kind === kind)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, s]) => ({ name, ...s }));

/** Spec files of the given domains for one layer folder (web or api). */
export const domainSpecs = (domains: readonly string[], layer: 'web' | 'api'): string[] =>
  domains.map((d) => `**/domains/${d}/tests/${layer}/**/*.spec.ts`);
