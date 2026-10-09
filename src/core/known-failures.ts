import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { FrameworkError } from './errors';
import { clientRoot } from './config/loader';

/**
 * Known-failures registry (#256, rule DEF-002): defects that break specific cases in specific
 * environments, each linked to a bug, reviewed by a person and expiring. Registered cases still run,
 * as expected failures, so a fixed defect shows up as "expected to fail but passed".
 */
export const knownFailureSchema = z.strictObject({
  /** Matches the test title path ("describe › title"): exact, or `contains` when set. */
  case: z.string().min(3),
  contains: z.boolean().default(false),
  /** Environments it applies to; ["*"] for all. */
  envs: z.array(z.string().min(1)).min(1),
  bug: z.string().min(2),
  reason: z.string().min(5),
  reviewedBy: z.string().min(2),
  /** After this date (YYYY-MM-DD) the entry no longer applies, forcing a review. */
  expires: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  enabled: z.boolean().default(true),
});
export const knownFailuresFileSchema = z.strictObject({ failures: z.array(knownFailureSchema).default([]) });
export type KnownFailure = z.output<typeof knownFailureSchema>;

/** Reads the client's known-failures.json; an absent file means no known failures. `dir` = a clients folder. */
export function loadKnownFailures(client: string, dir?: string): KnownFailure[] {
  const file = path.join(dir ? path.join(dir, client) : clientRoot(client), 'known-failures.json');
  if (!fs.existsSync(file)) return [];
  const parsed = knownFailuresFileSchema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (!parsed.success) {
    throw new FrameworkError(
      `Invalid ${path.relative(process.cwd(), file)}:\n${z.prettifyError(parsed.error)}`,
      'KNOWN_FAILURES_INVALID',
    );
  }
  return parsed.data.failures;
}

/** The enabled, unexpired entry that applies to a case in an environment, if any. */
export function matchKnownFailure(
  entries: readonly KnownFailure[],
  title: string,
  env: string,
  today: string = new Date().toISOString().slice(0, 10),
): KnownFailure | undefined {
  return entries.find(
    (e) =>
      e.enabled &&
      e.expires >= today &&
      (e.envs.includes('*') || e.envs.includes(env)) &&
      (e.contains ? title.includes(e.case) : title === e.case),
  );
}
