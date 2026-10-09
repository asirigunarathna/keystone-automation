/**
 * Defect record check (#384; rules DEF-006, DEF-007, DEF-008): validates a client's defect records
 * against one lifecycle, separate severity and priority, and root cause on closure, and writes
 * reports/defects.md. Records live in clients/<client>/defects.json, or come from a tracker export
 * mapped to the same fields (--file). Deterministic; --strict exits 1 on any finding.
 *
 *   npm run defects -- --client <name> [--file <defects.json>] [--strict]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';

export const STATES = ['new', 'open', 'deferred', 'rejected', 'fixed', 'confirmed', 'closed'];
export const SEVERITIES = ['critical', 'high', 'medium', 'low'];
export const PRIORITIES = ['p1', 'p2', 'p3', 'p4'];
/** Where a defect was introduced or found, earliest first (phase containment, DDP). */
export const PHASES = [
  'requirements',
  'design',
  'code',
  'unit-test',
  'integration-test',
  'system-test',
  'acceptance',
  'production',
];
export const ROOT_CAUSES = [
  'requirements',
  'design',
  'code',
  'configuration',
  'data',
  'environment',
  'test',
  'third-party',
];

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Lenient on the fields the rules check, so a gap is reported against its rule, not as a parse error. */
export const defectSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(3),
  state: z.enum(STATES),
  owner: z.string().min(2).optional(),
  severity: z.enum(SEVERITIES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  foundIn: z.enum(PHASES).optional(),
  introducedIn: z.enum(PHASES).optional(),
  rootCause: z.enum(ROOT_CAUSES).optional(),
  /** Why it was rejected or deferred. */
  reason: z.string().min(5).optional(),
  opened: date,
  closed: date.optional(),
  reopened: z.number().int().min(0).default(0),
  /** Who found it first in production: customer-reported share (#396). */
  reportedBy: z.enum(['customer', 'monitoring', 'testing', 'support']).optional(),
  /** Link to the blameless root-cause review of an escaped or critical defect. */
  review: z.string().min(3).optional(),
});
export const defectsFileSchema = z.strictObject({ defects: z.array(defectSchema).default([]) });

const DONE = new Set(['confirmed', 'closed']);

/** Findings per rule for parsed defect records. */
export function checkDefects(defects) {
  const out = [];
  const add = (rule, d, finding) => out.push({ rule, id: d.id, finding });
  const seen = new Set();
  for (const d of defects) {
    if (seen.has(d.id)) add('DEF-006', d, 'duplicate id');
    seen.add(d.id);
    if (!d.owner) add('DEF-006', d, `no owner in state ${d.state}`);
    if (['rejected', 'deferred'].includes(d.state) && !d.reason)
      add('DEF-006', d, `${d.state} without a reason`);
    if (d.state === 'closed' && !d.closed) add('DEF-006', d, 'closed without a closed date');
    if (d.closed && d.closed < d.opened) add('DEF-006', d, 'closed before it was opened');
    if (!d.severity) add('DEF-007', d, 'no severity (set by testing)');
    if (!d.priority && !['new', 'rejected'].includes(d.state))
      add('DEF-007', d, 'no priority (set by the business in triage)');
    if (!d.foundIn) add('DEF-008', d, 'phase found not recorded');
    if (DONE.has(d.state) && !d.rootCause) add('DEF-008', d, 'closed without a root cause');
    if (DONE.has(d.state) && !d.introducedIn) add('DEF-008', d, 'closed without the phase introduced');
    if (d.introducedIn && d.foundIn && PHASES.indexOf(d.introducedIn) > PHASES.indexOf(d.foundIn))
      add('DEF-008', d, `introduced in ${d.introducedIn} after it was found in ${d.foundIn}`);
    if (
      d.foundIn === 'production' &&
      ['critical', 'high'].includes(d.severity) &&
      DONE.has(d.state) &&
      !d.review
    )
      add('DEF-008', d, 'escaped high or critical defect without a blameless review link');
  }
  return out;
}

/** Counts by state and severity, for the report header. */
export function summarise(defects) {
  const count = (key, values) =>
    values.map((v) => `${v} ${defects.filter((d) => d[key] === v).length}`).join(' · ');
  return { states: count('state', STATES), severities: count('severity', SEVERITIES) };
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
  const client = opt('client');
  if (!client && !opt('file')) {
    console.error('Usage: npm run defects -- --client <name> [--file <defects.json>] [--strict]');
    process.exit(1);
  }
  const file = path.resolve(opt('file') ?? path.join(workspaceOf(client), 'defects.json'));
  if (!existsSync(file)) {
    console.log(`defects: no records at ${path.relative(root, file)}`);
    return;
  }
  const parsed = defectsFileSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (!parsed.success) {
    console.error(`Invalid ${path.relative(root, file)}:\n${z.prettifyError(parsed.error)}`);
    process.exit(1);
  }
  const { defects } = parsed.data;
  const findings = checkDefects(defects);
  const { states, severities } = summarise(defects);
  const reports = path.join(root, 'reports');
  mkdirSync(reports, { recursive: true });
  writeFileSync(
    path.join(reports, 'defects.md'),
    [
      `# Defect records${client ? ` — ${client}` : ''}`,
      '',
      `${defects.length} record(s) · ${states}`,
      '',
      `Severity: ${severities}`,
      '',
      '## Findings',
      '',
      ...(findings.length
        ? findings.map((f) => `- **${f.rule}** ${f.id}: ${f.finding}`)
        : ['- None: every record follows the lifecycle, severity, priority and root-cause rules.']),
      '',
    ].join('\n'),
  );
  console.log(`defects: ${defects.length} record(s), ${findings.length} finding(s) → reports/defects.md`);
  if (argv.includes('--strict') && findings.length) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
