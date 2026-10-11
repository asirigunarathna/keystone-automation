/**
 * Keystone's own requirement statuses, proven by its tests (#536): every SRS requirement claimed
 * Built or Partial must name test files in docs/product/srs-evidence.json, and each of them must
 * have passed in the latest run (reports/junit.xml). Writes reports/srs-status.md.
 *
 *   node scripts/srs-status.mjs [--check] [--srs <file>] [--evidence <file>] [--junit <file>] [--out <dir>]
 *   (--check exits 1 on any requirement claimed without proof)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const opt = (n, fallback) =>
  argv.includes(`--${n}`) ? path.resolve(argv[argv.indexOf(`--${n}`) + 1]) : fallback;
const srs = readFileSync(opt('srs', path.join(root, 'docs/product/srs.md')), 'utf8');
const {
  evidence,
  policy = {},
  external = {},
} = JSON.parse(readFileSync(opt('evidence', path.join(root, 'docs/product/srs-evidence.json')), 'utf8'));
const junitFile = opt('junit', path.join(root, 'reports/junit.xml'));
const out = opt('out', path.join(root, 'reports'));
if (!existsSync(junitFile)) {
  console.error('srs-status: no reports/junit.xml; run the tests first (npm test)');
  process.exit(1);
}
const junit = readFileSync(junitFile, 'utf8');
const attr = (tag, name) => Number(new RegExp(`\\s${name}="(\\d+)"`).exec(tag)?.[1] ?? 0);
const suites = new Map(
  [...junit.matchAll(/<testsuite\s[^>]{0,2000}>/g)].map(([tag]) => [
    /\sname="([^"]{1,500})"/.exec(tag)?.[1],
    { tests: attr(tag, 'tests'), failed: attr(tag, 'failures') + attr(tag, 'errors') },
  ]),
);

// Table rows "| ID | requirement | status | cards |", split by cell (no backtracking regex).
const rows = srs
  .split('\n')
  .map((line) => line.split('|').map((cell) => cell.trim()))
  .filter((cells) => /^[A-Z]{3}-\d+$/.test(cells[1] ?? ''))
  .map((cells) => ({ id: cells[1], status: cells[3], claimed: /^(Built|Partial)/.test(cells[3]) }));
const ids = new Set(rows.map((r) => r.id));
const problems = [];
for (const id of Object.keys(evidence))
  if (!ids.has(id)) problems.push(`${id}: evidence for a requirement the SRS does not have`);

const report = rows.map((r) => {
  if (policy[r.id]) return { ...r, verdict: 'proven by policy', proof: policy[r.id] };
  if (external[r.id]) return { ...r, verdict: 'proven outside this repository', proof: external[r.id] };
  const files = evidence[r.id] ?? [];
  const results = files.map((f) => ({ f, s: suites.get(f) }));
  const missing = results.filter((x) => !x.s || !x.s.tests).map((x) => x.f);
  const failing = results.filter((x) => x.s?.failed).map((x) => x.f);
  const proven = files.length > 0 && !missing.length && !failing.length;
  if (r.claimed && !files.length) problems.push(`${r.id} claims ${r.status} with no evidence`);
  if (r.claimed && missing.length) problems.push(`${r.id}: no results for ${missing.join(', ')}`);
  if (failing.length) problems.push(`${r.id}: failing evidence ${failing.join(', ')}`);
  const verdict = proven
    ? 'proven by tests'
    : r.claimed
      ? 'NOT PROVEN'
      : files.length
        ? 'evidence, not claimed'
        : '—';
  const tests = results.reduce((n, x) => n + (x.s?.tests ?? 0), 0);
  return { ...r, verdict, proof: files.length ? `${tests} tests in ${files.length} file(s)` : '' };
});

mkdirSync(out, { recursive: true });
writeFileSync(
  path.join(out, 'srs-status.md'),
  [
    '# SRS status, proven',
    '',
    '| Requirement | Claimed | Verdict | Proof |',
    '| --- | --- | --- | --- |',
    ...report.map((r) => `| ${r.id} | ${r.status} | ${r.verdict} | ${r.proof} |`),
    '',
  ].join('\n'),
);
const proven = report.filter((r) => r.claimed && !r.verdict.startsWith('NOT')).length;
const claimed = report.filter((r) => r.claimed).length;
console.log(`srs-status: ${proven}/${claimed} claimed requirements proven → reports/srs-status.md`);
if (problems.length) {
  console.error(`- ${problems.join('\n- ')}`);
  if (process.argv.includes('--check')) process.exit(1);
}
