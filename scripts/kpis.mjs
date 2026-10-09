/**
 * KPI calculator (#391; catalogue docs/kpis.md, rules REP-006, REP-007, REP-009): computes the
 * catalogue KPIs that run results, run history, defect records and the profile plan can answer,
 * and writes reports/kpis.md and reports/kpis.json with each value beside the client's target.
 * Deterministic: the same inputs give the same numbers; KPIs without data are listed, not guessed.
 *
 *   npm run kpis -- --client <name> [--runs 20] [--today YYYY-MM-DD]
 * Reads reports/summary.json, reports/keystone-results.json, reports/history.jsonl,
 * clients/<client>/defects.json and clients/<client>/profile.json (plan), each when present.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';

const OPEN = new Set(['new', 'open', 'deferred', 'fixed']);
const DONE = new Set(['confirmed', 'closed']);
const REVIEW_PHASES = new Set(['requirements', 'design']);
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : undefined);
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const bySeverity = (list) =>
  ['critical', 'high', 'medium', 'low']
    .map((s) => `${s} ${list.filter((d) => d.severity === s).length}`)
    .join(', ');

/**
 * Every KPI the inputs can answer, keyed by catalogue id: { value, unit, detail }.
 * @param {{summary?: object, results?: object, history?: object[], defects?: object[], plan?: object, today: string}} input
 */
export function computeKpis({ summary, results, history = [], defects, plan, today }) {
  const out = {};
  const set = (id, value, unit, detail) => {
    if (value !== undefined) out[id] = { value, unit, detail };
  };

  // Automation health, from run history.
  if (history.length) {
    const sum = (k) => history.reduce((a, r) => a + (r.counts?.[k] ?? 0), 0);
    const executed = sum('passed') + sum('failed') + sum('flaky');
    set('pass-rate', pct(sum('passed') + sum('flaky'), executed), '%', `${history.length} runs`);
    set('flaky-rate', pct(sum('flaky'), executed), '%', `${sum('flaky')} of ${executed} executions`);
    const durations = history.map((r) => r.durationMs ?? 0).sort((a, b) => a - b);
    const median = durations[Math.floor(durations.length / 2)];
    set('feedback-time', Math.round((median / 60_000) * 10) / 10, 'min', 'median run duration');
  }

  // Coverage, from the latest run.
  const reqs = summary?.requirements ?? [];
  if (reqs.length)
    set(
      'requirement-coverage',
      pct(reqs.filter((r) => r.status === 'passed').length, reqs.length),
      '%',
      `${reqs.length} requirements`,
    );
  const risks = plan?.risks ?? [];
  if (risks.length && results) {
    const cases = (results.suites ?? []).flatMap((s) => s.cases ?? []);
    // Cases tagged @risk:<id> mitigate that risk (#383); untagged risks fall back to their domain.
    const mitigated = (r) => {
      const tagged = cases.filter((c) => (c.tags ?? []).includes(`@risk:${r.id}`));
      const mine = tagged.length
        ? tagged
        : cases.filter((c) => (c.tags ?? []).includes(`@domain:${r.domain}`));
      return mine.length > 0 && mine.every((c) => ['passed', 'flaky', 'skipped'].includes(c.status));
    };
    const score = (r) => r.likelihood * r.impact;
    const total = risks.reduce((a, r) => a + score(r), 0);
    const covered = risks.filter((r) => mitigated(r));
    set(
      'risk-coverage',
      pct(
        covered.reduce((a, r) => a + score(r), 0),
        total,
      ),
      '%',
      `open: ${
        risks
          .filter((r) => !covered.includes(r))
          .map((r) => r.id)
          .join(', ') || 'none'
      }`,
    );
  }

  // Defect flow and effectiveness, from defect records.
  if (defects?.length) {
    const valid = defects.filter((d) => d.state !== 'rejected');
    const escaped = valid.filter((d) => d.foundIn === 'production');
    const open = defects.filter((d) => OPEN.has(d.state));
    const preRelease = valid.filter((d) => d.foundIn && d.foundIn !== 'production');
    const phased = valid.filter((d) => d.introducedIn && d.foundIn);
    const done = defects.filter((d) => DONE.has(d.state));
    set('escaped-defects', escaped.length, 'defects', bySeverity(escaped));
    set('open-defects-by-severity', open.length, 'defects', bySeverity(open));
    set(
      'defect-detection-percentage',
      pct(preRelease.length, preRelease.length + escaped.length),
      '%',
      `${preRelease.length} before release, ${escaped.length} after`,
    );
    set(
      'phase-containment',
      pct(phased.filter((d) => d.introducedIn === d.foundIn).length, phased.length),
      '%',
      `${phased.length} defects with both phases`,
    );
    set(
      'review-effectiveness',
      pct(preRelease.filter((d) => REVIEW_PHASES.has(d.foundIn)).length, preRelease.length),
      '%',
      'found in requirements or design',
    );
    set(
      'defect-rejection-rate',
      pct(defects.length - valid.length, defects.length),
      '%',
      `${defects.length} reports`,
    );
    set(
      'defect-reopen-rate',
      pct(done.filter((d) => (d.reopened ?? 0) > 0).length, done.length),
      '%',
      `${done.length} closed`,
    );
    if (open.length)
      set(
        'defect-age',
        Math.round(open.reduce((a, d) => a + days(d.opened, today), 0) / open.length),
        'days',
        'mean age of open defects',
      );
    const month = (d) => d.slice(0, 7);
    const months = [...new Set(defects.flatMap((d) => [month(d.opened), d.closed && month(d.closed)]))]
      .filter(Boolean)
      .sort()
      .slice(-3);
    set(
      'defect-find-fix-trend',
      months
        .map(
          (m) =>
            `${m} +${defects.filter((d) => month(d.opened) === m).length}/-${defects.filter((d) => d.closed && month(d.closed) === m).length}`,
        )
        .join(' '),
      'opened/closed',
      'last three months',
    );
  }
  return out;
}

const readJson = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : undefined);

function main() {
  const argv = process.argv.slice(2);
  const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
  const client = opt('client');
  if (!client) {
    console.error('Usage: npm run kpis -- --client <name> [--runs 20] [--today YYYY-MM-DD]');
    process.exit(1);
  }
  const reports = path.join(root, 'reports');
  const dir = workspaceOf(client);
  const historyFile = path.join(reports, 'history.jsonl');
  const history = existsSync(historyFile)
    ? readFileSync(historyFile, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
        .filter((r) => r.client === client)
        .slice(-Number(opt('runs') ?? 20))
    : [];
  const summary = readJson(path.join(reports, 'summary.json'));
  const results = readJson(path.join(reports, 'keystone-results.json'));
  const plan = readJson(path.join(dir, 'profile.json'))?.plan;
  const today = opt('today') ?? new Date().toISOString().slice(0, 10);
  const kpis = computeKpis({
    summary: summary?.client === client ? summary : undefined,
    results: results?.client === client ? results : undefined,
    history,
    defects: readJson(path.join(dir, 'defects.json'))?.defects,
    plan,
    today,
  });
  const targets = new Map([
    ...(plan?.exitCriteria ?? []).map((c) => [c.kpi, { target: c.target, owner: 'exit criterion' }]),
    ...(plan?.kpis ?? []).map((k) => [k.id, { target: k.target, owner: k.owner }]),
  ]);
  const ids = [...new Set([...targets.keys(), ...Object.keys(kpis)])];
  const rows = ids.map((id) => ({ id, ...kpis[id], ...targets.get(id) }));
  mkdirSync(reports, { recursive: true });
  writeFileSync(
    path.join(reports, 'kpis.json'),
    `${JSON.stringify({ client, today, kpis: rows }, null, 2)}\n`,
  );
  writeFileSync(
    path.join(reports, 'kpis.md'),
    [
      `# KPIs — ${client}`,
      '',
      `Computed ${today} from run results, ${history.length} runs of history, defect records and the profile plan. Targets come from the plan; "no data" means the source is missing, not that the KPI is fine.`,
      '',
      '| KPI | Value | Target | Owner | Basis |',
      '| --- | --- | --- | --- | --- |',
      ...rows.map(
        (r) =>
          `| ${r.id} | ${r.value === undefined ? 'no data' : `${r.value}${r.unit === '%' ? '%' : ` ${r.unit}`}`} | ${r.target ?? '—'} | ${r.owner ?? '—'} | ${r.detail ?? '—'} |`,
      ),
      '',
    ].join('\n'),
  );
  console.log(
    `kpis: ${Object.keys(kpis).length} computed, ${rows.filter((r) => r.value === undefined).length} targeted without data → reports/kpis.md`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
