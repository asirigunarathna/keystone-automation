import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { FrameworkError } from './errors';
import { PROJECT_ROOT } from './config/loader';
import { bundledIp } from './ip';

/**
 * The QA KPI catalogue (#390): every metric Keystone recommends, as validated data in
 * catalogue/kpis.json. Each KPI states the question it answers, its formula, which direction is
 * better, where its data comes from and whether Keystone computes it yet. Rules name the KPIs that
 * measure them (Rule.measures); docs/kpis.md is rendered from the same file.
 */

/** Families, from the product outwards to delivery and cost. */
export const KPI_FAMILIES = {
  product: 'Product quality',
  coverage: 'Coverage and progress',
  effectiveness: 'Test effectiveness',
  defects: 'Defect flow',
  automation: 'Automation health',
  delivery: 'Delivery performance (DORA)',
  operations: 'Operations and reliability',
  cost: 'Cost and effort',
} as const;
export type KpiFamily = keyof typeof KPI_FAMILIES;

/** Where the data comes from; Keystone computes only from deterministic sources. */
export const KPI_SOURCES = [
  'run-history',
  'ci',
  'defect-tracker',
  'profile',
  'production',
  'engagement',
] as const;

const id = z.string().regex(/^[a-z][a-z0-9-]*$/, 'kebab-case id');

export const kpiSchema = z.strictObject({
  id,
  family: z.enum(Object.keys(KPI_FAMILIES) as [KpiFamily]),
  name: z.string().min(3),
  /** The decision the KPI informs (goal-question-metric). */
  question: z.string().min(10),
  formula: z.string().min(5),
  better: z.enum(['higher', 'lower', 'target']),
  /** A starting target an engagement tunes; absent when only the trend matters. */
  target: z.string().optional(),
  source: z.enum(KPI_SOURCES),
  /**
   * built: Keystone computes it today (ref names the command); reported: needs client figures Keystone
   * cannot derive, so the engagement reports it (ref says what); planned: ref names the card.
   */
  keystone: z.strictObject({
    status: z.enum(['built', 'reported', 'planned']),
    ref: z.string().min(2),
  }),
  sources: z.array(z.string()).min(1),
});
export type Kpi = z.output<typeof kpiSchema>;

export const KPIS_FILE = path.join(PROJECT_ROOT, 'catalogue', 'kpis.json');

/** Loads and validates the KPI catalogue; ids are unique. */
export function loadKpis(file?: string): Kpi[] {
  // An installed runtime reads its sealed copy of the catalogue (ADR 0022).
  const sealed = file === undefined ? bundledIp()?.catalogue['kpis.json'] : undefined;
  const parsed = z
    .strictObject({ kpis: z.array(kpiSchema) })
    .safeParse(sealed ?? JSON.parse(fs.readFileSync(file ?? KPIS_FILE, 'utf8')));
  if (!parsed.success) {
    throw new FrameworkError(`Invalid KPI catalogue:\n${z.prettifyError(parsed.error)}`, 'KPIS_INVALID');
  }
  const seen = new Set<string>();
  for (const k of parsed.data.kpis) {
    if (seen.has(k.id)) throw new FrameworkError(`Duplicate KPI id ${k.id}`, 'KPIS_INVALID');
    seen.add(k.id);
  }
  return parsed.data.kpis;
}
