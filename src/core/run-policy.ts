import { z } from 'zod';
import { FrameworkError } from './errors';
import { tagProblems } from './tags';

/**
 * Run policy (#80): for each trigger, which tagged cases run and on which target (ADR 0009, 0010).
 * Selection never copies tests; it is a filter over tags. Clients override individual triggers.
 */

/** Built-in triggers, from the developer's machine to the nightly gate. Clients may add their own. */
export const RUN_TRIGGERS = [
  'pre-push',
  'pr',
  'pre-stage',
  'stage',
  'main',
  'nightly',
  'monitor',
  'deploy',
] as const;

/** Where a run happens (ADR 0010). */
export const RUN_TARGETS = ['local', 'container', 'cloud'] as const;
export type RunTarget = (typeof RUN_TARGETS)[number];

/** A tag is acceptable in a policy when the taxonomy knows it (suite tags are not required here). */
const knownTag = (tag: string): boolean => !tagProblems([tag, '@smoke']).some((p) => p.tag === tag);

export const runPolicyEntrySchema = z.object({
  /** Cases carrying any of these tags run; empty means every case. */
  tags: z.array(z.string().refine(knownTag, 'unknown tag (ADR 0009)')).default([]),
  target: z.enum(RUN_TARGETS),
});

export const runPolicySchema = z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), runPolicyEntrySchema);

export type RunPolicyEntry = z.output<typeof runPolicyEntrySchema>;
export type RunPolicy = Record<string, RunPolicyEntry>;

/** Keystone's default policy: cheap and local early, complete at the shared gates. */
export const DEFAULT_RUN_POLICY: RunPolicy = {
  'pre-push': { tags: [], target: 'local' }, // affected tests only (the wrapper adds --only-changed)
  pr: { tags: ['@smoke', '@sanity'], target: 'cloud' }, // affected tests only
  'pre-stage': { tags: [], target: 'container' }, // full regression locally before promoting
  stage: { tags: [], target: 'cloud' },
  main: { tags: ['@smoke'], target: 'cloud' },
  nightly: { tags: [], target: 'cloud' },
  monitor: { tags: ['@monitor'], target: 'cloud' }, // read-only journeys on a schedule (#286)
  deploy: { tags: ['@smoke', '@sanity'], target: 'cloud' }, // the deployed environment, started by the app's pipeline (#261)
};

/** Monitor runs are read-only: modules refuse writes so a monitor never changes production. */
export const isMonitorRun = (): boolean =>
  process.env.RUN_TRIGGER === 'monitor' || process.env.KEYSTONE_MONITOR === '1';

export interface ResolvedRun {
  trigger: string;
  target: RunTarget;
  /** Playwright-style filter over test titles and tags; undefined runs everything. */
  grep?: RegExp;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Default policy overlaid with the client's entries, resolved for one trigger. */
export function resolveRunPolicy(clientPolicy: RunPolicy | undefined, trigger: string): ResolvedRun {
  const policy = { ...DEFAULT_RUN_POLICY, ...(clientPolicy ?? {}) };
  const entry = policy[trigger];
  if (!entry) {
    throw new FrameworkError(
      `Unknown run trigger "${trigger}" (known: ${Object.keys(policy).join(', ')})`,
      'RUN_TRIGGER_UNKNOWN',
    );
  }
  // A tag matches only as a whole tag: followed by whitespace or the end, never as a prefix.
  const grep = entry.tags.length ? new RegExp(`(${entry.tags.map(escape).join('|')})(?=\\s|$)`) : undefined;
  return { trigger, target: entry.target, grep };
}
