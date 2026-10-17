import { FrameworkError } from './errors';

/**
 * Test tag taxonomy (ADR 0009). A test case is written once and tagged into every suite it belongs
 * to; suites, layers, domains and traceability ids are all tags, so selection never copies tests.
 */

/** Suite tags: which run a case belongs to. Every client case carries at least one (or a @feature tag). */
/** @monitor: a read-only journey also run on a schedule against production (#286). */
export const SUITE_TAGS = ['@smoke', '@sanity', '@regression', '@e2e', '@monitor'] as const;

/** Control tags change how a case is treated, not which suite it is in. */
/** @isolated: the case changes state other cases read, so it runs alone after them (#486). */
export const CONTROL_TAGS = ['@quarantine', '@isolated'] as const;

/**
 * Test design techniques by family (#383, rules DES-001, DES-010): `@technique:<name>`. Families follow
 * the testing books: specification-based (black-box), structure-based (white-box) and experience-based.
 */
export const TECHNIQUE_FAMILIES = {
  specification: [
    'equivalence-partitioning',
    'boundary-value',
    'decision-table',
    'cause-effect',
    'state-transition',
    'pairwise',
    'classification-tree',
    'use-case',
    'domain-analysis',
    'contract',
    'property-based',
    'metamorphic',
    'operational-profile',
  ],
  structure: ['statement', 'decision', 'condition', 'mc-dc', 'path', 'data-flow'],
  experience: ['error-guessing', 'checklist', 'exploratory', 'attack', 'defect-taxonomy'],
} as const;
export type TechniqueFamily = keyof typeof TECHNIQUE_FAMILIES;
const TECHNIQUES: readonly string[] = Object.values(TECHNIQUE_FAMILIES).flat();

/** Prefixed tags (`@<prefix>:<value>`) and the values each accepts. */
export const TAG_PREFIXES = {
  /** Feature suite: `@feature:checkout`. Counts as a suite tag. */
  feature: /^[a-z][a-z0-9-]*$/,
  /** Business domain the case belongs to: `@domain:orders`. At most one. */
  domain: /^[a-z][a-z0-9-]*$/,
  /** API layer L0 stability … L4 business: `@layer:L2`. At most one. */
  layer: /^L[0-4]$/,
  /** Requirement id for traceability: `@req:ORD-12`. */
  req: /^[A-Za-z][A-Za-z0-9._-]*$/,
  /** Acceptance criterion the case verifies (#535): `@ac:ORD-12/AC-2` (requirement, then criterion). */
  ac: /^[A-Za-z][A-Za-z0-9._-]*\/[A-Za-z][A-Za-z0-9._-]*$/,
  /** Test case id for traceability: `@tc:TC-310`. */
  tc: /^[A-Za-z][A-Za-z0-9._-]*$/,
  /** Defect the case reproduces, traced both ways (#485): `@bug:ACME-6`. */
  bug: /^[A-Za-z][A-Za-z0-9._-]*$/,
  /** API operation the case exercises (OpenAPI operationId): `@op:getPetById` (#75). */
  op: /^[A-Za-z][A-Za-z0-9._-]*$/,
  /** Design technique that derived the case: `@technique:boundary-value` (#383). */
  technique: new RegExp(`^(${TECHNIQUES.join('|')})$`),
  /** Product risk the case mitigates, an id from the profile plan: `@risk:payment-failure` (#383). */
  risk: /^[a-z][a-z0-9-]*$/,
} as const satisfies Record<string, RegExp>;

export type TagPrefix = keyof typeof TAG_PREFIXES;
const SINGLE: readonly TagPrefix[] = ['domain', 'layer'];

export interface TagProblem {
  tag: string;
  reason: string;
}

const isPrefix = (p: string): p is TagPrefix => Object.hasOwn(TAG_PREFIXES, p);

/** Everything wrong with one case's tags; empty when they follow the taxonomy. */
export function tagProblems(tags: readonly string[]): TagProblem[] {
  const problems: TagProblem[] = [];
  const seen = new Map<TagPrefix, number>();
  let suite = false;

  for (const tag of tags) {
    if ((SUITE_TAGS as readonly string[]).includes(tag)) {
      suite = true;
      continue;
    }
    if ((CONTROL_TAGS as readonly string[]).includes(tag)) continue;

    const match = /^@([a-z]+):(.+)$/.exec(tag);
    const prefix = match?.[1];
    if (!match || !prefix || !isPrefix(prefix)) {
      problems.push({ tag, reason: 'not in the taxonomy (ADR 0009)' });
      continue;
    }
    if (!TAG_PREFIXES[prefix].test(match[2] ?? '')) {
      problems.push({ tag, reason: `invalid value for @${prefix}` });
      continue;
    }
    seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
    if (prefix === 'feature') suite = true;
  }

  for (const prefix of SINGLE) {
    if ((seen.get(prefix) ?? 0) > 1)
      problems.push({ tag: `@${prefix}:…`, reason: `at most one @${prefix} tag` });
  }
  if (!suite) {
    problems.push({
      tag: '(none)',
      reason: `needs a suite tag: ${SUITE_TAGS.join(', ')} or @feature:<name>`,
    });
  }
  return problems;
}

/** Throws `TAG_INVALID`, naming every problem, when a case's tags break the taxonomy. */
export function assertValidTags(tags: readonly string[], where: string): void {
  const problems = tagProblems(tags);
  if (!problems.length) return;
  const list = problems.map((p) => `  ${p.tag}: ${p.reason}`).join('\n');
  throw new FrameworkError(`Invalid tags on "${where}":\n${list}`, 'TAG_INVALID');
}
