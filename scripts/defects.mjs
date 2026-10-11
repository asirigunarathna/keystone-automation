/**
 * Defect record check (#384; rules DEF-006, DEF-007, DEF-008): validates a client's defect records
 * against one lifecycle, separate severity and priority, and root cause on closure, and writes
 * reports/defects.md. Records live in clients/<client>/defects.json, or come from a tracker export
 * mapped to the same fields (--file). Deterministic; --strict exits 1 on any finding.
 *
 *   npm run defects -- --client <name> [--file <defects.json>] [--strict]
 *
 * Traced both ways (#485, SRS TRC-3): `trace` joins each defect to the cases that reproduce it
 * (`@bug:<id>` tags, or known failures naming it), their latest outcome and evidence, and its tracker
 * ticket; it says which defects need re-verifying or reopening and which failures no defect explains.
 *
 *   npm run defects -- trace --client <name> [--results reports/keystone-results.json] [--strict]
 *   npm run defects -- file [--client <name>] [--env <env>]
 *       files the open defects into the tracker adapter enabled in client.config.ts (#486), with the
 *       trace's cases, verdict and evidence; writes the tickets back to defects.json
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { nodeBin, packageArgs } from './lib/bin.mjs';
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
  /** The tracker ticket (#488): key and address. */
  ticket: z.strictObject({ key: z.string().min(1), url: z.url() }).optional(),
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

const FIXED = new Set(['fixed', 'confirmed', 'closed']);
const NOT_A_DEFECT = new Set(['rejected']);
const linkedBy = (c, d, knownFailures) => {
  if ((c.tags ?? []).some((t) => t.toLowerCase() === `@bug:${d.id.toLowerCase()}`)) return 'tag';
  const kf = knownFailures.find(
    (k) =>
      (k.bug === d.id || k.bug === d.ticket?.url || (k.reason ?? '').includes(`(${d.id})`)) &&
      (k.contains ? c.title.includes(k.case) : c.title === k.case),
  );
  return kf ? 'known-failure' : undefined;
};

/**
 * Defects ↔ cases ↔ outcome ↔ evidence ↔ ticket (#485). `cases` are the latest run's results-model
 * cases; `knownFailures` the client's registry. A verdict per defect, and failures nobody tracks.
 */
export function traceDefects({ defects, cases, knownFailures = [] }) {
  const linkedCases = new Set();
  const traced = defects
    .filter((d) => !NOT_A_DEFECT.has(d.state))
    .map((d) => {
      const links = cases
        .map((c) => ({ c, via: linkedBy(c, d, knownFailures) }))
        .filter((x) => x.via)
        .map(({ c, via }) => {
          linkedCases.add(c);
          return {
            case: c.title,
            status: c.status,
            via,
            evidence: (c.artifacts ?? []).map((a) => a.path ?? a.uri).filter(Boolean),
          };
        });
      const failing = links.some((l) => ['failed', 'timedOut'].includes(l.status));
      const ran = links.filter((l) => l.status !== 'skipped');
      const verdict = !links.length
        ? 'no reproducing case'
        : failing
          ? FIXED.has(d.state)
            ? 'regressed: reopen'
            : 'reproduced'
          : !ran.length
            ? 'not run'
            : FIXED.has(d.state)
              ? 'verified: cases pass'
              : 're-verify: its cases now pass';
      return { id: d.id, title: d.title, state: d.state, ticket: d.ticket, links, verdict };
    });
  const untracked = cases
    .filter((c) => ['failed', 'timedOut'].includes(c.status) && !linkedCases.has(c))
    .map((c) => ({ case: c.title, error: (c.error?.message ?? '').split('\n')[0] }));
  return { defects: traced, untracked };
}

const ATTENTION = new Set(['no reproducing case', 'regressed: reopen', 're-verify: its cases now pass']);

function trace(argv, opt) {
  const client = opt('client');
  const dir = workspaceOf(client);
  const read = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);
  const { defects } = defectsFileSchema.parse(read(path.join(dir, 'defects.json'), { defects: [] }));
  const { failures: knownFailures = [] } = read(path.join(dir, 'known-failures.json'), {});
  const resultsFile = path.resolve(opt('results') ?? path.join(root, 'reports/keystone-results.json'));
  if (!existsSync(resultsFile)) {
    console.error(
      `defects trace: no results at ${path.relative(root, resultsFile)} (enable the json-results adapter and run)`,
    );
    process.exit(1);
  }
  const run = JSON.parse(readFileSync(resultsFile, 'utf8'));
  // Evidence paths relative to the project: a ticket never carries a machine's own directories.
  const relative = (a) => ({
    ...a,
    ...(a.path ? { path: path.relative(root, a.path).split(path.sep).join('/') } : {}),
  });
  const cases = (run.suites ?? [])
    .flatMap((s) => s.cases)
    .map((c) => ({ ...c, artifacts: (c.artifacts ?? []).map(relative) }));
  const result = traceDefects({ defects, cases, knownFailures });
  const reports = path.join(root, 'reports');
  mkdirSync(reports, { recursive: true });
  writeFileSync(
    path.join(reports, 'defect-trace.json'),
    `${JSON.stringify({ run: run.id, env: run.env, runUrl: run.ci?.runUrl, ...result }, null, 2)}\n`,
  );
  const ticket = (d) => (d.ticket ? `[${d.ticket.key}](${d.ticket.url})` : 'no ticket');
  writeFileSync(
    path.join(reports, 'defect-trace.md'),
    [
      `# Defects traced both ways — ${client ?? run.client} (${run.env}, run ${run.id})`,
      '',
      '| Defect | State | Ticket | Verdict | Cases (latest outcome) | Evidence |',
      '| --- | --- | --- | --- | --- | --- |',
      ...result.defects.map(
        (d) =>
          `| ${d.id} ${d.title} | ${d.state} | ${ticket(d)} | ${d.verdict} | ${d.links.map((l) => `${l.case} (${l.status}, ${l.via})`).join('<br>') || '—'} | ${d.links.flatMap((l) => l.evidence).length} file(s) |`,
      ),
      '',
      '## Failures no defect explains',
      '',
      ...(result.untracked.length
        ? result.untracked.map((u) => `- ${u.case}: ${u.error}`)
        : ['- None: every failure is linked to a defect.']),
      '',
    ].join('\n'),
  );
  const attention = result.defects.filter((d) => ATTENTION.has(d.verdict)).length;
  console.log(
    `defects trace: ${result.defects.length} defect(s), ${attention} need attention, ${result.untracked.length} untracked failure(s) → reports/defect-trace.md`,
  );
  if (argv.includes('--strict') && (attention || result.untracked.length)) process.exit(1);
}

/** Filing runs inside the test runner, where client.config.ts and the tracker adapters load. */
function fileTask(opt) {
  const env = { ...process.env, KEYSTONE_DEFECTS_TASK: 'file' };
  delete env.RUN_TRIGGER;
  if (opt('client')) env.CLIENT = opt('client');
  if (opt('env')) env.TEST_ENV = opt('env');
  const res = spawnSync(
    nodeBin,
    packageArgs('@playwright/test', 'playwright', ['test', '--project=keystone-defects', '--reporter=line']),
    { cwd: root, env, stdio: ['ignore', 'inherit', 'inherit'] },
  );
  const report = path.join(root, 'reports/defects-file.md');
  if (existsSync(report)) console.log(readFileSync(report, 'utf8'));
  process.exit(res.status ?? 1);
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
  if (argv[0] === 'trace') return trace(argv, opt);
  if (argv[0] === 'file') return fileTask(opt);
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
