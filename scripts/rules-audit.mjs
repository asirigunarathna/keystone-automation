/**
 * Rule audit (#392; rules STR-012, STR-013): for one client and release, every applicable must rule
 * is classified by the evidence behind it, and nonconformances are listed for an auditor to sign.
 *
 *   evidenced       a per-release artefact exists and passes (strategy, defects, KPIs, gate, run summary)
 *   control         enforced in the pipeline (lint, scaffold, verify) with no per-release artefact;
 *                   listed for the auditor to confirm, not claimed as evidence
 *   reviewed        a person recorded the review for this release in clients/<client>/reviews.json
 *   nonconformance  none of the above: the rule has no evidence for this release
 *
 *   npm run ks -- rules audit --client <c> --release <version> [--strict]
 * Needs keystone.decisions.json from npm run ks -- init. Writes reports/audit-<client>-<release>.md
 * and .json; --strict exits 1 on any nonconformance. Deterministic: no timestamps beyond the inputs.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');

/**
 * Per-release evidence, matched on an enforcement ref. Each returns { ok, note } or undefined when
 * its artefact is absent.
 */
export const EVIDENCE = [
  {
    match: /#381/,
    artefact: 'TEST-STRATEGY.md',
    judge: (read) => {
      const text = read('client:TEST-STRATEGY.md');
      if (text === undefined) return undefined;
      const ok = text.includes('- None: the plan carries everything the applicable rules check.');
      return { ok, note: ok ? 'no planning gaps' : 'planning gaps listed in TEST-STRATEGY.md' };
    },
  },
  {
    match: /#384/,
    artefact: 'reports/defects.md',
    judge: (read) => {
      const text = read('reports/defects.md');
      if (text === undefined) return undefined;
      const ok = text.includes('- None: every record follows');
      return { ok, note: ok ? 'defect records conform' : 'defect record findings in reports/defects.md' };
    },
  },
  {
    match: /#391/,
    artefact: 'reports/kpis.md',
    judge: (read) =>
      read('reports/kpis.md') === undefined ? undefined : { ok: true, note: 'KPIs computed' },
  },
  {
    match: /#276/,
    artefact: 'reports/gate.md',
    judge: (read) => {
      const text = read('reports/gate.md');
      if (text === undefined) return undefined;
      const verdict = text.match(/# Release gate: (\S+)/)?.[1] ?? 'unknown';
      return { ok: verdict === 'GO' || verdict === 'CONDITIONAL', note: `gate ${verdict}` };
    },
  },
  {
    match: /#104/,
    artefact: 'reports/summary.json',
    judge: (read) => {
      const text = read('reports/summary.json');
      if (text === undefined) return undefined;
      const reqs = JSON.parse(text).requirements ?? [];
      if (!reqs.length) return undefined;
      const failing = reqs.filter((r) => r.status !== 'passed').map((r) => r.id);
      return {
        ok: !failing.length,
        note: failing.length
          ? `requirements not passing: ${failing.join(', ')}`
          : `${reqs.length} requirements passing`,
      };
    },
  },
  {
    match: /#61\b/,
    artefact: 'reports/trends.md',
    judge: (read) =>
      read('reports/trends.md') === undefined ? undefined : { ok: true, note: 'trends reported' },
  },
  {
    match: /#109\b/,
    artefact: 'reports/flaky.md',
    judge: (read) =>
      read('reports/flaky.md') === undefined ? undefined : { ok: true, note: 'flaky detector ran' },
  },
];
const CONTROL_KINDS = new Set(['lint', 'scaffold', 'check', 'gate']);

/**
 * Classifies each applicable must rule for one release.
 * @param {{rules: object[], applicable: string[], reviews: object[], release: string, read: (key: string) => string | undefined}} input
 */
export function audit({ rules, applicable, reviews, release, read }) {
  const ids = new Set(applicable);
  return rules
    .filter((r) => r.level === 'must' && ids.has(r.id))
    .map((r) => {
      // Any failing artefact makes the rule nonconforming, even when another one passes.
      const results = r.enforcement
        .map((e) => EVIDENCE.find((x) => x.match.test(e.ref)))
        .filter((s, i, all) => s && all.indexOf(s) === i)
        .map((s) => ({ ...s.judge(read), artefact: s.artefact }))
        .filter((x) => x.ok !== undefined);
      const failed = results.filter((x) => !x.ok).map((x) => x.note);
      const passed = results.filter((x) => x.ok);
      if (!failed.length && passed.length)
        return {
          id: r.id,
          title: r.title,
          status: 'evidenced',
          note: passed.map((x) => `${x.note} (${x.artefact})`).join('; '),
        };
      const review = reviews.find((v) => v.rule === r.id && v.release === release);
      if (failed.length)
        return { id: r.id, title: r.title, status: 'nonconformance', note: failed.join('; ') };
      if (review)
        return {
          id: r.id,
          title: r.title,
          status: 'reviewed',
          note: `${review.by}, ${review.date}: ${review.note}`,
        };
      const control = r.enforcement.filter((e) => CONTROL_KINDS.has(e.kind));
      if (control.length)
        return {
          id: r.id,
          title: r.title,
          status: 'control',
          note: control.map((e) => `${e.kind}: ${e.ref}`).join('; '),
        };
      return {
        id: r.id,
        title: r.title,
        status: 'nonconformance',
        note: 'no evidence and no review recorded',
      };
    });
}

const ORDER = ['nonconformance', 'evidenced', 'reviewed', 'control'];

function main() {
  const argv = process.argv.slice(2);
  const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
  const client = opt('client');
  const release = opt('release');
  const clientDir = path.join(root, opt('clients') ?? 'clients', client ?? '');
  const decisionsFile = path.join(clientDir, 'keystone.decisions.json');
  if (!client || !release || !existsSync(decisionsFile)) {
    console.error(
      'Usage: npm run ks -- rules audit --client <c> --release <version> [--strict]   (after npm run ks -- init)',
    );
    process.exit(1);
  }
  const rules = readdirSync(path.join(root, 'rules'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .flatMap((f) => JSON.parse(readFileSync(path.join(root, 'rules', f), 'utf8')).rules);
  const applicable = JSON.parse(readFileSync(decisionsFile, 'utf8'))
    .decisions.filter((d) => d.kind === 'rule')
    .map((d) => d.key);
  const reviewsFile = path.join(clientDir, 'reviews.json');
  const reviews = existsSync(reviewsFile) ? JSON.parse(readFileSync(reviewsFile, 'utf8')).reviews : [];
  const reports = path.resolve(root, opt('reports') ?? 'reports');
  const read = (key) => {
    const file = key.startsWith('client:')
      ? path.join(clientDir, key.slice(7))
      : path.join(reports, key.slice(8));
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  };
  const rows = audit({ rules, applicable, reviews, release, read }).sort(
    (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.id.localeCompare(b.id),
  );
  const count = (s) => rows.filter((r) => r.status === s).length;
  const base = path.join(reports, `audit-${client}-${release}`);
  mkdirSync(reports, { recursive: true });
  writeFileSync(`${base}.json`, `${JSON.stringify({ client, release, rules: rows }, null, 2)}\n`);
  writeFileSync(
    `${base}.md`,
    [
      `# Rule audit — ${client} ${release}`,
      '',
      `${rows.length} applicable must rules · evidenced ${count('evidenced')} · reviewed ${count('reviewed')} · by control ${count('control')} · **nonconformances ${count('nonconformance')}**`,
      '',
      'Evidenced: a release artefact passes. Reviewed: recorded in `reviews.json` for this release. By control: enforced in the pipeline without a per-release artefact; the auditor confirms the control ran. Nonconformance: needs an owner and a due date.',
      '',
      '| Rule | Status | Evidence or gap |',
      '| --- | --- | --- |',
      ...rows.map((r) => `| ${r.id} ${r.title} | ${r.status} | ${r.note.replace(/\|/g, '\\|')} |`),
      '',
      '## Sign-off',
      '',
      '| Role | Name | Date | Decision |',
      '| --- | --- | --- | --- |',
      '| Lead auditor | | | conforming / conforming with actions / nonconforming |',
      '| QA owner | | | |',
      '',
    ].join('\n'),
  );
  console.log(
    `audit ${client} ${release}: ${rows.length} must rules, ${count('nonconformance')} nonconformance(s) → ${path.relative(root, base)}.md`,
  );
  if (argv.includes('--strict') && count('nonconformance')) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
