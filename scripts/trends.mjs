/**
 * Run trends (#61): pass rate, flaky rate, duration and the most unstable cases across recent runs,
 * from reports/history.jsonl (written by every run; carried between CI runs by the cache).
 *
 *   npm run trends -- [--client <c>] [--env <e>] [--trigger <t>] [--runs 30]
 * Filter by trigger to compare like with like (a single-spec run is not a suite run).
 * Writes reports/trends.md.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const reports = path.resolve(opt('reports') ?? path.join(root, 'reports'));
const file = path.join(reports, 'history.jsonl');
const limit = Number(opt('runs') ?? 30);

const runs = (
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : []
)
  .filter(
    (r) =>
      (!opt('client') || r.client === opt('client')) &&
      (!opt('env') || r.env === opt('env')) &&
      (!opt('trigger') || r.trigger === opt('trigger')),
  )
  .slice(-limit);

const pct = (n) => `${(n * 100).toFixed(1)}%`;
const total = (r) => r.counts.passed + r.counts.failed + r.counts.flaky;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const lines = [`# Run trends${opt('client') ? ` — ${opt('client')}` : ''}`, ''];
if (!runs.length) lines.push('No runs recorded yet.');
else {
  const executed = sum(runs.map(total));
  const passRate = executed ? sum(runs.map((r) => r.counts.passed)) / executed : 0;
  const flakyRate = executed ? sum(runs.map((r) => r.counts.flaky)) / executed : 0;
  const greenRuns = runs.filter((r) => r.status === 'passed').length;
  const durations = runs.map((r) => r.durationMs).filter((d) => typeof d === 'number');
  const half = Math.floor(durations.length / 2);
  const mean = (xs) => (xs.length ? sum(xs) / xs.length : 0);
  const recent = mean(durations.slice(half));
  const earlier = mean(durations.slice(0, half));
  const change = earlier ? (recent - earlier) / earlier : 0;
  lines.push(
    `Last ${runs.length} runs: **${greenRuns}/${runs.length} green** · case pass rate ${pct(passRate)} · flaky rate ${pct(flakyRate)}${
      durations.length > 1
        ? ` · duration ${Math.round(recent / 1000)}s (${change >= 0 ? '+' : ''}${pct(change)} vs earlier runs)`
        : ''
    }`,
    '',
    '| When | Trigger | Status | Passed | Failed | Flaky | Duration |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...runs
      .slice(-10)
      .reverse()
      .map(
        (r) =>
          `| ${r.at.slice(0, 16).replace('T', ' ')} | ${r.trigger ?? '—'} | ${r.status} | ${r.counts.passed} | ${r.counts.failed} | ${r.counts.flaky} | ${r.durationMs ? `${Math.round(r.durationMs / 1000)}s` : '—'} |`,
      ),
  );
  const unstable = new Map();
  for (const r of runs) for (const u of r.unstable ?? []) unstable.set(u.key, (unstable.get(u.key) ?? 0) + 1);
  const top = [...unstable].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (top.length)
    lines.push('', 'Most unstable cases (failed or flaky):', ...top.map(([k, n]) => `- ${n}× ${k}`));
}
writeFileSync(path.join(reports, 'trends.md'), `${lines.join('\n')}\n`);
console.log(lines.slice(0, 3).join('\n'));
