/**
 * Release quality gate (#276): a go / conditional / no-go verdict with the risks and evidence
 * behind it, from the run summary and history. Deterministic rules; a no-go exits 1 so CI blocks
 * the promotion; conditional passes with risks a person accepts in the release ticket.
 *
 *   npm run gate -- [--client c] [--max-flaky-rate 0.02]
 * Writes reports/gate.md.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const reports = path.resolve(opt('reports') ?? path.join(root, 'reports'));
const read = (f) =>
  existsSync(path.join(reports, f)) ? readFileSync(path.join(reports, f), 'utf8') : undefined;

const summary = JSON.parse(read('summary.json') ?? 'null');
if (!summary) {
  console.error('gate: no reports/summary.json — run the suite first');
  process.exit(2);
}
const history = (read('history.jsonl') ?? '')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .filter((r) => !opt('client') || r.client === opt('client'))
  .slice(-20);
const maxFlakyRate = Number(opt('max-flaky-rate') ?? 0.02);

const blockers = [];
const risks = [];
const c = summary.counts;
if (c.failed)
  blockers.push(
    `${c.failed} failed case(s): ${summary.failures
      .slice(0, 5)
      .map((f) => f.title)
      .join('; ')}`,
  );
for (const r of summary.requirements ?? [])
  if (r.status === 'failed') blockers.push(`requirement ${r.id} failing`);
for (const p of summary.perf ?? [])
  if (/ [1-9]\d* high/.test(p)) blockers.push(`security: ${p.replace(/^security: /, '')}`);
if (summary.status === 'interrupted' || summary.status === 'timedout') blockers.push(`run ${summary.status}`);

// No executed case means no evidence: never GO on an empty run (#421, REP-004, STR-006).
if (c.passed + c.failed + c.flaky === 0)
  risks.push('no cases executed in this run: nothing evidences this release');
if (c.flaky) risks.push(`${c.flaky} flaky case(s) in this run`);
const executed = history.reduce((a, r) => a + r.counts.passed + r.counts.failed + r.counts.flaky, 0);
const flakyRate = executed ? history.reduce((a, r) => a + r.counts.flaky, 0) / executed : 0;
if (flakyRate > maxFlakyRate)
  risks.push(
    `flaky rate ${(flakyRate * 100).toFixed(1)}% over ${history.length} runs (limit ${maxFlakyRate * 100}%)`,
  );
if (summary.knownFailures?.length)
  risks.push(`${summary.knownFailures.length} known product defect(s) still open`);
if (summary.amber?.length)
  risks.push(`${summary.amber.length} amber finding(s) (contract gaps, lens findings, healed locators)`);
if (summary.healed) risks.push(`${summary.healed} healed locator(s) awaiting a fix`);
if (c.skipped && c.skipped > (c.passed + c.failed) / 2)
  risks.push(`${c.skipped} skipped cases: coverage of this run is partial`);

const verdict = blockers.length ? 'NO-GO' : risks.length ? 'CONDITIONAL' : 'GO';
const lines = [
  `# Release gate: ${verdict}`,
  '',
  `${summary.client ?? ''}/${summary.env ?? ''} · ${c.passed} passed · ${c.failed} failed · ${c.flaky} flaky · ${c.skipped} skipped · history ${history.length} run(s)`,
  '',
  ...(blockers.length ? ['## Blockers', '', ...blockers.map((b) => `- ${b}`), ''] : []),
  ...(risks.length ? ['## Risks to accept', '', ...risks.map((r) => `- ${r}`), ''] : []),
  verdict === 'GO'
    ? 'No blockers or open risks.'
    : verdict === 'CONDITIONAL'
      ? 'Promote only when the release owner accepts each risk in the release ticket.'
      : 'Promotion blocked until the blockers are fixed or registered as known defects (DEF-002).',
];
writeFileSync(path.join(reports, 'gate.md'), `${lines.join('\n')}\n`);
console.log(lines.slice(0, 3).join('\n'));
process.exit(verdict === 'NO-GO' ? 1 : 0);
