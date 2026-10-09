/**
 * Planning data in a client profile (#381): risks, entry and exit criteria, quality-characteristic
 * decisions, platforms, roles, KPIs and estimation, so the rules that need them are checked by
 * Keystone instead of left to review. Deterministic: planGaps() lists what an applicable rule needs
 * and the profile lacks; the generator renders both into TEST-STRATEGY.md and fails on must gaps
 * with --strict.
 */
import { z } from 'zod';

export const APPROACHES = [
  'risk-based',
  'requirements-based',
  'model-based',
  'methodical',
  'process-compliant',
  'exploratory',
  'consultative',
  'regression-averse',
];
/** ISO/IEC 25010:2023 product quality characteristics (NFR-007). */
export const CHARACTERISTICS = [
  'functional-suitability',
  'performance-efficiency',
  'compatibility',
  'interaction-capability',
  'reliability',
  'security',
  'maintainability',
  'flexibility',
  'safety',
];
export const LIFECYCLES = ['plan-driven', 'scrum', 'safe', 'kanban', 'continuous-delivery'];
export const OPERATING_MODELS = ['embedded', 'system-team', 'tcoe', 'managed-service'];

const kebab = z.string().regex(/^[a-z][a-z0-9-]*$/);
const owner = z.string().min(2);
const score = z.number().int().min(1).max(5);

export const planSchema = z.strictObject({
  lifecycle: z.enum(LIFECYCLES).optional(),
  operatingModel: z.enum(OPERATING_MODELS).optional(),
  approaches: z.array(z.strictObject({ name: z.enum(APPROACHES), why: z.string().min(10) })).default([]),
  risks: z
    .array(
      z.strictObject({
        id: kebab,
        domain: kebab,
        risk: z.string().min(10),
        likelihood: score,
        impact: score,
        owner,
        mitigation: z.string().min(10),
      }),
    )
    .default([]),
  entryCriteria: z.array(z.string().min(5)).default([]),
  /** Exit criteria are KPI targets from catalogue/kpis.json. */
  exitCriteria: z.array(z.strictObject({ kpi: kebab, target: z.string().min(1) })).default([]),
  characteristics: z
    .partialRecord(
      z.enum(CHARACTERISTICS),
      z.union([
        z.strictObject({ scope: z.literal('in'), target: z.string().min(3) }),
        z.strictObject({ scope: z.literal('out'), reason: z.string().min(10) }),
      ]),
    )
    .default({}),
  platforms: z
    .array(z.strictObject({ name: z.string().min(2), share: z.number().min(0).max(100).optional() }))
    .default([]),
  /** IEEE 1012 integrity level or safety class (STR-014). */
  integrity: z.strictObject({ standard: z.string().min(3), level: z.string().min(1) }).optional(),
  roles: z.strictObject({ strategy: owner, triage: owner, acceptance: z.array(owner).min(1) }).optional(),
  kpis: z.array(z.strictObject({ id: kebab, target: z.string().min(1), owner })).default([]),
  estimation: z
    .strictObject({
      methods: z.array(z.string().min(3)).min(2),
      assumptions: z.string().min(10),
      /** Estimate and actual test effort in days: test-effort-variance (#396). */
      estimateDays: z.number().positive().optional(),
      actualDays: z.number().nonnegative().optional(),
    })
    .optional(),
});

/** KPI families a balanced set covers (REP-009); delivery joins for frequent releases. */
const coreFamilies = (facts) => [
  'product',
  'coverage',
  'effectiveness',
  'automation',
  ...(facts.has('frequent-releases') ? ['delivery'] : []),
];

/**
 * What applicable rules need from the plan and the profile lacks.
 * @param {object} p parsed profile (plan may be absent)
 * @param {Set<string>} facts derived profile facts
 * @param {{id: string, level: string}[]} applicable rules that apply to this client
 * @param {{id: string, family: string}[]} kpis the KPI catalogue
 * @returns {{rule: string, level: string, gap: string}[]}
 */
export function planGaps(p, facts, applicable, kpis) {
  const plan = planSchema.parse(p.plan ?? {});
  const byId = new Map(kpis.map((k) => [k.id, k]));
  const checks = {
    'STR-007': () => [
      ...(plan.risks.length ? [] : ['no product risks recorded']),
      ...p.domains
        .filter((d) => d.risk === 'high' && !plan.risks.some((r) => r.domain === d.name))
        .map((d) => `high-risk domain ${d.name} has no scored risk`),
      ...plan.risks
        .filter((r) => !p.domains.some((d) => d.name === r.domain))
        .map((r) => `risk ${r.id} names unknown domain ${r.domain}`),
    ],
    'STR-008': () => [
      ...(plan.entryCriteria.length ? [] : ['no entry criteria']),
      ...(plan.exitCriteria.length ? [] : ['no exit criteria']),
      ...plan.exitCriteria
        .filter((c) => !byId.has(c.kpi))
        .map((c) => `exit criterion names unknown KPI ${c.kpi}`),
    ],
    'STR-009': () => (plan.approaches.length ? [] : ['no test approaches named']),
    'STR-012': () => (plan.roles ? [] : ['no QA plan owners (roles.strategy, roles.triage)']),
    'STR-014': () => (plan.integrity ? [] : ['no integrity level or safety class']),
    'STR-015': () => (plan.lifecycle ? [] : ['lifecycle not stated']),
    'DEL-009': () => (plan.operatingModel ? [] : ['QA operating model not stated']),
    'LAY-008': () => (plan.roles?.acceptance.length ? [] : ['no acceptance owners']),
    'DEF-007': () => (plan.roles?.triage ? [] : ['no triage owner to set priority']),
    'DEL-006': () => (plan.estimation ? [] : ['no estimation methods and assumptions']),
    'NFR-007': () =>
      CHARACTERISTICS.filter((c) => !plan.characteristics[c]).map(
        (c) => `quality characteristic ${c} not decided`,
      ),
    'NFR-010': () => (plan.platforms.length ? [] : ['no supported platforms declared']),
    'REP-009': () => {
      const unknown = plan.kpis.filter((k) => !byId.has(k.id)).map((k) => `unknown KPI ${k.id}`);
      const families = new Set(plan.kpis.map((k) => byId.get(k.id)?.family));
      const missing = coreFamilies(facts)
        .filter((f) => !families.has(f))
        .map((f) => `no KPI from family ${f}`);
      return [...unknown, ...missing];
    },
  };
  return applicable.flatMap((r) =>
    (checks[r.id]?.() ?? []).map((gap) => ({ rule: r.id, level: r.level, gap })),
  );
}

/** Rule ids the plan check enforces (shown as their enforcement in the rule base). */
export const PLAN_CHECKED_RULES = [
  'STR-007',
  'STR-008',
  'STR-009',
  'STR-012',
  'STR-014',
  'STR-015',
  'DEL-009',
  'LAY-008',
  'DEF-007',
  'DEL-006',
  'NFR-007',
  'NFR-010',
  'REP-009',
];
