import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { FrameworkError } from './errors';
import { PROJECT_ROOT } from './config/loader';
import { bundledIp } from './ip';

/**
 * The QA/QE rule base (#294): Keystone's practice as versioned, validated rules. Rules live as data
 * in rules/<area>.json; the licensed runtime packages a versioned copy, and the framework generator
 * selects them by a client's profile facts. Gates and lint enforce them; docs/rules.md is rendered
 * from the source files.
 */

/** Areas, top (strategy) to bottom (governance of tooling). The code prefixes every rule id. */
export const RULE_AREAS = {
  STR: 'Strategy and governance',
  REQ: 'Requirements and testability',
  DES: 'Test design',
  LAY: 'Test levels and layers',
  FUN: 'Functional testing',
  NFR: 'Non-functional testing',
  DAT: 'Test data and environments',
  AUT: 'Automation engineering',
  TQA: 'Test code quality',
  EXE: 'Execution and CI/CD',
  DEF: 'Defects and triage',
  REP: 'Reporting and metrics',
  DEL: 'Delivery and engagement',
  SUS: 'Sustainability',
  SEC: 'Security and privacy of testing',
  AIG: 'AI governance',
} as const;
export type RuleArea = keyof typeof RULE_AREAS;

export const RULE_LEVELS = ['must', 'should', 'may'] as const;
export const ENFORCEMENT_KINDS = ['lint', 'gate', 'scaffold', 'check', 'review', 'doc'] as const;

/** Facts a client profile can assert; a rule's appliesWhen is written in these terms. */
export const PROFILE_FACTS = [
  'ui',
  'api',
  'openapi',
  'mobile',
  'performance-critical',
  'accessibility-required',
  'regulated',
  'personal-data',
  'multi-environment',
  'legacy-suite',
  'microservices',
  'events',
  'ai-enabled',
  'frequent-releases',
  'safety-critical',
  'medical-device',
  'payments',
  'health-data',
] as const;
export type ProfileFact = (typeof PROFILE_FACTS)[number];

const fact = z.enum(PROFILE_FACTS);

export const ruleSchema = z.strictObject({
  id: z.string().regex(/^[A-Z]{3}-\d{3}$/, 'id like AUT-001'),
  level: z.enum(RULE_LEVELS),
  title: z.string().min(3),
  statement: z.string().min(10),
  rationale: z.string().min(10),
  /** Absent: always applies. any: at least one fact; all: every fact. */
  appliesWhen: z.strictObject({ any: z.array(fact).optional(), all: z.array(fact).optional() }).optional(),
  enforcement: z.array(z.strictObject({ kind: z.enum(ENFORCEMENT_KINDS), ref: z.string().min(2) })).min(1),
  sources: z.array(z.string()).default([]),
  /** KPI ids from catalogue/kpis.json that measure whether the rule is working (#390). */
  measures: z.array(z.string().regex(/^[a-z][a-z0-9-]*$/)).default([]),
});
export type Rule = z.output<typeof ruleSchema> & { area: RuleArea };

const fileSchema = z.strictObject({
  area: z.enum(Object.keys(RULE_AREAS) as [RuleArea]),
  rules: z.array(ruleSchema),
});

/** The rule base in the Keystone source; an installed runtime reads its sealed copy instead (ADR 0022). */
export const RULES_DIR = path.join(PROJECT_ROOT, 'rules');

/** Rule files by name: from a directory, or from the runtime's sealed IP when none is given. */
function ruleFiles(dir?: string): [string, unknown][] {
  const sealed = dir === undefined ? bundledIp() : null;
  if (sealed) return Object.entries(sealed.rules).sort(([a], [b]) => a.localeCompare(b));
  const from = dir ?? RULES_DIR;
  return fs
    .readdirSync(from)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => [f, JSON.parse(fs.readFileSync(path.join(from, f), 'utf8'))]);
}

/** Loads and validates every rules/<area>.json; ids are unique and prefixed by their area. */
export function loadRules(dir?: string): Rule[] {
  const rules: Rule[] = [];
  const seen = new Set<string>();
  for (const [file, data] of ruleFiles(dir)) {
    const parsed = fileSchema.safeParse(data);
    if (!parsed.success) {
      throw new FrameworkError(
        `Invalid rules file ${file}:\n${z.prettifyError(parsed.error)}`,
        'RULES_INVALID',
      );
    }
    const { area } = parsed.data;
    if (file !== `${area.toLowerCase()}.json`) {
      throw new FrameworkError(`Rules file ${file} declares area ${area}`, 'RULES_INVALID');
    }
    for (const rule of parsed.data.rules) {
      if (!rule.id.startsWith(`${area}-`))
        throw new FrameworkError(`${rule.id} is not in area ${area}`, 'RULES_INVALID');
      if (seen.has(rule.id)) throw new FrameworkError(`Duplicate rule id ${rule.id}`, 'RULES_INVALID');
      seen.add(rule.id);
      rules.push({ ...rule, area });
    }
  }
  return rules;
}

/** The rules that apply to a client with these profile facts. */
export function rulesFor(rules: readonly Rule[], facts: Iterable<ProfileFact>): Rule[] {
  const has = new Set(facts);
  return rules.filter(({ appliesWhen: w }) => {
    if (!w) return true;
    if (w.all && !w.all.every((f) => has.has(f))) return false;
    if (w.any && !w.any.some((f) => has.has(f))) return false;
    return true;
  });
}
