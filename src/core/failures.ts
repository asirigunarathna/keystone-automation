import fs from 'node:fs';
import { z } from 'zod';

/**
 * Failure triage (#277, #278): every failure gets its most likely cause from ordered, deterministic
 * rules, and a fix recorded for a similar failure before, with a confidence score. No AI (ADR 0011).
 */
export const FAILURE_CATEGORIES = ['flaky', 'environment', 'data', 'test', 'product', 'unknown'] as const;
export type FailureCategory = (typeof FAILURE_CATEGORIES)[number];

export interface FailureInput {
  error: string;
  /** Playwright outcome: "flaky" means it passed on retry. */
  outcome?: string;
}

/** First match wins: environment and data issues often look like product failures, so they come first. */
const RULES: { category: FailureCategory; pattern: RegExp; reason: string }[] = [
  {
    category: 'environment',
    pattern: /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|socket hang up|net::ERR_/i,
    reason: 'service unreachable',
  },
  {
    category: 'environment',
    pattern: /\b(502|503|504)\b|Bad Gateway|Service Unavailable|Gateway Timeout/i,
    reason: 'gateway or service unavailable',
  },
  {
    category: 'environment',
    pattern:
      /PERF_NO_RUNNER|SECURITY_NO_RUNNER|container runtime|browserType\.launch|Executable doesn't exist/i,
    reason: 'tooling missing on the runner',
  },
  {
    category: 'data',
    pattern: /\b409\b|already exists|duplicate|unique constraint|DATA_NOT_SYNTHETIC/i,
    reason: 'test data conflict',
  },
  {
    category: 'test',
    pattern: /strict mode violation|resolved to \d+ elements/i,
    reason: 'ambiguous locator',
  },
  {
    category: 'test',
    pattern:
      /HAR_MISSING|TAG_INVALID|LENS_NOT_FOUND|MODULE_NOT_FOUND|is not a function|ReferenceError|TypeError: Cannot read/i,
    reason: 'test code or setup',
  },
  {
    category: 'test',
    pattern: /waiting for (getBy|locator)|element\(s\) not found|toBeVisible\(\) failed/i,
    reason: 'element not found: check the ui scan (npm run ui -- scan)',
  },
  {
    category: 'product',
    pattern:
      /\b500\b|Internal Server Error|API_L[0-2]_|API_L2_CONTRACT|schema_mismatch|undocumented_status|invalid_json_body/i,
    reason: 'server error or contract break',
  },
  {
    category: 'product',
    pattern:
      /PERF_OVER_BUDGET|SECURITY_FINDINGS|LENS_RED|Lens findings|Performance budgets|Security baseline/i,
    reason: 'non-functional budget or finding',
  },
  {
    category: 'product',
    pattern: /expect\(|toBe|toEqual|toHaveText|toContain|AssertionError|expected .* to/i,
    reason: 'assertion on behaviour',
  },
];

export function classifyFailure({ error, outcome }: FailureInput): {
  category: FailureCategory;
  reason: string;
} {
  if (outcome === 'flaky') return { category: 'flaky', reason: 'passed on retry' };
  const rule = RULES.find((r) => r.pattern.test(error));
  return rule
    ? { category: rule.category, reason: rule.reason }
    : { category: 'unknown', reason: 'no rule matched' };
}

/** Tokens that identify a failure without its run-specific values (numbers, ids, quoted data, urls). */
export function failureSignature(error: string): Set<string> {
  const text = error
    .split('\n')
    .filter((l) => l.trim() && !/^\s+at /.test(l))
    .slice(0, 3)
    .join(' ')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' url ')
    .replace(/"[^"]*"|'[^']*'/g, ' value ')
    .replace(/[0-9a-f]{8,}|\d+/g, ' n ');
  return new Set(text.split(/[^a-z_]+/).filter((t) => t.length > 1));
}

const similarity = (a: Set<string>, b: Set<string>) => {
  const shared = [...a].filter((t) => b.has(t)).length;
  return a.size + b.size === 0 ? 0 : shared / (a.size + b.size - shared);
};

export const failureKbEntrySchema = z.object({
  error: z.string().min(1),
  fix: z.string().min(5),
  category: z.enum(FAILURE_CATEGORIES).optional(),
  addedBy: z.string().min(1),
  addedAt: z.iso.date(),
});
export type FailureKbEntry = z.infer<typeof failureKbEntrySchema>;

export function loadFailureKb(file: string): FailureKbEntry[] {
  return fs.existsSync(file)
    ? z.array(failureKbEntrySchema).parse(JSON.parse(fs.readFileSync(file, 'utf8')))
    : [];
}

/** The best recorded fix for a failure, when similar enough (default 0.6), with its confidence. */
export function knownFix(
  kb: FailureKbEntry[],
  error: string,
  threshold = 0.6,
): { fix: string; confidence: number; entry: FailureKbEntry } | undefined {
  const sig = failureSignature(error);
  let best: { fix: string; confidence: number; entry: FailureKbEntry } | undefined;
  for (const entry of kb) {
    const confidence = Math.round(similarity(sig, failureSignature(entry.error)) * 100) / 100;
    if (confidence >= threshold && (!best || confidence > best.confidence))
      best = { fix: entry.fix, confidence, entry };
  }
  return best;
}
