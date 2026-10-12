/**
 * KPI calculator (#391, #396; catalogue docs/kpis.md, rules REP-006, REP-007, REP-009, REP-010):
 * computes the catalogue KPIs that run results, run history, deployments, defect records, the
 * profile plan, git and imported coverage or mutation reports can answer, and writes
 * reports/kpis.md and reports/kpis.json with each value beside the client's target.
 * Deterministic: the same inputs give the same numbers; KPIs without data are listed, not guessed.
 *
 *   npm run kpis -- --client <name> [--runs 20] [--days 90] [--env production] [--today YYYY-MM-DD]
 *                   [--lcov <lcov.info> --base <git ref> --repo <app git dir>] [--mutation <mutation.json>]
 * Reads reports/summary.json, keystone-results.json, history.jsonl (suite and @monitor runs),
 * deployments.jsonl (npm run deploy), clients/<client>/defects.json and profile.json (plan), and
 * git history for quarantine age and test maintenance, each when present.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';
import { tool } from './lib/bin.mjs';

const OPEN = new Set(['new', 'open', 'deferred', 'fixed']);
const DONE = new Set(['confirmed', 'closed']);
const REVIEW_PHASES = new Set(['requirements', 'design']);
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : undefined);
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const bySeverity = (list) =>
  ['critical', 'high', 'medium', 'low']
    .map((s) => `${s} ${list.filter((d) => d.severity === s).length}`)
    .join(', ');

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : undefined;
};
const hours = (ms) => Math.round((ms / 3_600_000) * 10) / 10;
const tokens = (s) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !['viewport', 'browser', 'device'].includes(t));
// A project runs a platform through its engine or device: Chrome by Chromium, Safari by WebKit or
// an iPhone, Android by a Pixel or Galaxy (#559).
const ALIASES = {
  chromium: ['chrome'],
  webkit: ['safari'],
  msedge: ['edge'],
  iphone: ['ios', 'safari'],
  ipad: ['ios', 'safari'],
  pixel: ['android', 'chrome'],
  galaxy: ['android', 'chrome'],
};
const platformTokens = (s) => tokens(s).flatMap((t) => [t, ...(ALIASES[t] ?? [])]);

/** Branch coverage of changed lines: lcov BRDA records joined with `git diff -U0` hunks. */
export function changedBranchCoverage(lcov, diff) {
  const changed = new Map();
  let file;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) file = line.slice(4).replace(/^b\//, '');
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk && file) {
      const start = Number(hunk[1]);
      const set = changed.get(file) ?? new Set();
      for (let i = 0; i < Number(hunk[2] ?? 1); i++) set.add(start + i);
      changed.set(file, set);
    }
  }
  let total = 0;
  let taken = 0;
  let source;
  for (const line of lcov.split('\n')) {
    if (line.startsWith('SF:')) source = line.slice(3);
    const brda = /^BRDA:(\d+),[^,]*,[^,]*,(.+)$/.exec(line);
    if (!brda || !source) continue;
    const lines = [...changed].find(([f]) => source.endsWith(f))?.[1];
    if (!lines?.has(Number(brda[1]))) continue;
    total += 1;
    if (brda[2] !== '-' && Number(brda[2]) > 0) taken += 1;
  }
  return { taken, total };
}

/** Git pathspec for a client's test files: only tests can be quarantined, not guides that name the tag (#439). */
export const testFilesSpec = (clientRel) =>
  clientRel === '.' || !clientRel ? ':(glob)**/*.spec.ts' : `:(glob)${clientRel}/**/*.spec.ts`;

/** Stryker mutation score: detected (killed, timeout) over detected plus survived and no coverage. */
export function mutationScore(report) {
  const mutants = Object.values(report.files ?? {}).flatMap((f) => f.mutants ?? []);
  const n = (...states) => mutants.filter((m) => states.includes(m.status)).length;
  const detected = n('Killed', 'Timeout');
  return { detected, valid: detected + n('Survived', 'NoCoverage') };
}

/**
 * Every KPI the inputs can answer, keyed by catalogue id: { value, unit, detail }.
 * @param {{summary?: object, results?: object, history?: object[], monitors?: object[],
 *   deployments?: object[], defects?: object[], plan?: object, quarantined?: {file: string, since: string}[],
 *   testCommits?: {subject: string}[], coverage?: {taken: number, total: number},
 *   mutation?: {detected: number, valid: number}, days?: number, today: string}} input
 */
export function computeKpis({
  summary,
  results,
  history = [],
  monitors = [],
  deployments = [],
  defects,
  plan,
  quarantined,
  testCommits,
  coverage,
  mutation,
  days: windowDays = 90,
  today,
}) {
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
  // Security findings, from the security lens lines in the run summary (same source as the gate).
  const scans = (summary?.perf ?? []).filter((l) => l.startsWith('security: '));
  if (scans.length) {
    const sum = (sev) =>
      scans.reduce((a, l) => a + Number(new RegExp(`(\\d+) ${sev}\\b`).exec(l)?.[1] ?? 0), 0);
    set(
      'security-findings',
      sum('high'),
      'high',
      `high ${sum('high')}, medium ${sum('medium')}, low ${sum('low')}`,
    );
  }
  if (summary?.counts) {
    const c = summary.counts;
    const executed = c.passed + c.failed + c.flaky;
    set(
      'test-execution-progress',
      pct(executed, executed + c.skipped),
      '%',
      `${executed} executed, ${c.skipped} not run`,
    );
  }
  if (plan?.platforms?.length && results) {
    const projects = [
      ...new Set(
        (results.suites ?? [])
          .filter((s) => (s.cases ?? []).some((c) => ['passed', 'flaky'].includes(c.status)))
          .map((s) => s.id.split(':')[0]),
      ),
    ];
    const tested = plan.platforms.filter((p) =>
      projects.some((pr) => tokens(p.name).every((t) => platformTokens(pr).includes(t))),
    );
    set(
      'platform-coverage',
      pct(tested.length, plan.platforms.length),
      '%',
      `untested: ${
        plan.platforms
          .filter((p) => !tested.includes(p))
          .map((p) => p.name)
          .join(', ') || 'none'
      }`,
    );
  }
  if (quarantined) {
    const ages = quarantined.map((q) => days(q.since, today));
    set(
      'quarantine-age',
      ages.length ? Math.max(...ages) : 0,
      'days',
      `${ages.length} quarantined file(s); oldest shown`,
    );
  }
  if (testCommits?.length) {
    const repairs = testCommits.filter((c) => /^fix(\(.+\))?!?:/.test(c.subject)).length;
    set(
      'test-maintenance-ratio',
      pct(repairs, testCommits.length),
      '%',
      `${repairs} of ${testCommits.length} test commits are fixes`,
    );
  }
  if (coverage?.total)
    set(
      'changed-code-coverage',
      pct(coverage.taken, coverage.total),
      '%',
      `${coverage.taken} of ${coverage.total} changed branches`,
    );
  if (mutation?.valid)
    set(
      'mutation-score',
      pct(mutation.detected, mutation.valid),
      '%',
      `${mutation.detected} of ${mutation.valid} mutants detected`,
    );

  // Delivery performance (DORA), from recorded deployments.
  const deploys = deployments.filter((d) => d.status !== 'restored');
  if (deploys.length) {
    const failed = deploys.filter((d) => d.status === 'failed');
    set(
      'deployment-frequency',
      Math.round((deploys.length / (windowDays / 7)) * 10) / 10,
      'per week',
      `${deploys.length} in ${windowDays} days`,
    );
    const leads = deploys
      .filter((d) => d.committedAt)
      .map((d) => Date.parse(d.at) - Date.parse(d.committedAt));
    if (leads.length) set('lead-time-for-changes', hours(median(leads)), 'h', 'median commit to deployment');
    set(
      'change-failure-rate',
      pct(failed.length, deploys.length),
      '%',
      `${failed.length} of ${deploys.length} deployments`,
    );
    set(
      'deployment-rework-rate',
      pct(deploys.filter((d) => d.kind === 'fix').length, deploys.length),
      '%',
      'unplanned fix deployments',
    );
    const recoveries = failed
      .map((f) => {
        const back = deployments.find(
          (d) => d.status === 'restored' && d.commit === f.commit && d.at >= f.at,
        );
        return back && Date.parse(back.at) - Date.parse(f.at);
      })
      .filter((x) => x !== undefined);
    if (recoveries.length)
      set(
        'failed-deployment-recovery-time',
        hours(median(recoveries)),
        'h',
        `${recoveries.length} recoveries`,
      );
  }

  // Operations, from @monitor runs: a passing run is a met SLO window; detection is bounded by the gap
  // between the last passing and the first failing run of each outage.
  if (monitors.length) {
    const ok = (r) => r.status === 'passed';
    set(
      'slo-attainment',
      pct(monitors.filter(ok).length, monitors.length),
      '%',
      `${monitors.length} monitor windows`,
    );
    const gaps = [];
    for (let i = 1; i < monitors.length; i++)
      if (!ok(monitors[i]) && ok(monitors[i - 1]))
        gaps.push(Date.parse(monitors[i].at) - Date.parse(monitors[i - 1].at));
    if (gaps.length)
      set(
        'mean-time-to-detect',
        Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length / 60_000),
        'min',
        `${gaps.length} outage(s); upper bound`,
      );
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
    const reported = escaped.filter((d) => d.reportedBy);
    if (reported.length)
      set(
        'customer-reported-defects',
        pct(reported.filter((d) => d.reportedBy === 'customer').length, reported.length),
        '%',
        `${reported.length} production defects with a reporter`,
      );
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
      .sort((a, b) => a.localeCompare(b, 'en'))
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
  const est = plan?.estimation;
  if (est?.estimateDays && est.actualDays !== undefined)
    set(
      'test-effort-variance',
      pct(est.actualDays - est.estimateDays, est.estimateDays),
      '%',
      `${est.actualDays} actual vs ${est.estimateDays} estimated days`,
    );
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
  const jsonl = (f) =>
    existsSync(f)
      ? readFileSync(f, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l))
          .filter((r) => r.client === client)
      : [];
  const today = opt('today') ?? new Date().toISOString().slice(0, 10);
  const windowDays = Number(opt('days') ?? 90);
  const since = new Date(Date.parse(today) - windowDays * 86_400_000).toISOString();
  const runs = jsonl(path.join(reports, 'history.jsonl'));
  const history = runs.filter((r) => r.trigger !== 'monitor').slice(-Number(opt('runs') ?? 20));
  const monitors = runs.filter((r) => r.trigger === 'monitor' && r.at >= since);
  const deployments = jsonl(path.join(reports, 'deployments.jsonl')).filter(
    (d) => d.env === (opt('env') ?? 'production') && d.at >= since,
  );
  const git = (...args) => {
    const r = spawnSync(tool('git'), args, { cwd: root, encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() : '';
  };
  // In a client framework repo the client is the repo root; pathspecs must still be valid.
  const clientRel = path.relative(root, dir) || '.';
  const testsSpec = clientRel === '.' ? ':(glob)**/tests/**' : `:(glob)${clientRel}/**/tests/**`;
  const quarantined = git('grep', '-l', '@quarantine', '--', testFilesSpec(clientRel))
    .split('\n')
    .filter(Boolean)
    .map((file) => ({
      file,
      since: git('log', '-S@quarantine', '--format=%cI', '--', file).split('\n').pop(),
    }))
    .filter((q) => q.since);
  const testCommits = git('log', `--since=${since}`, '--format=%s', '--', testsSpec)
    .split('\n')
    .filter(Boolean)
    .map((subject) => ({ subject }));
  let coverage;
  if (opt('lcov') && opt('base')) {
    const repo = path.resolve(opt('repo') ?? root);
    const diff = spawnSync(tool('git'), ['-C', repo, 'diff', '-U0', `${opt('base')}...HEAD`], {
      encoding: 'utf8',
    }).stdout;
    coverage = changedBranchCoverage(readFileSync(path.resolve(opt('lcov')), 'utf8'), diff);
  }
  const mutation = opt('mutation') ? mutationScore(readJson(path.resolve(opt('mutation')))) : undefined;
  const summary = readJson(path.join(reports, 'summary.json'));
  const results = readJson(path.join(reports, 'keystone-results.json'));
  const plan = readJson(path.join(dir, 'profile.json'))?.plan;
  const kpis = computeKpis({
    summary: summary?.client === client ? summary : undefined,
    results: results?.client === client ? results : undefined,
    history,
    monitors,
    deployments,
    defects: readJson(path.join(dir, 'defects.json'))?.defects,
    plan,
    quarantined: existsSync(dir) ? quarantined : undefined,
    testCommits,
    coverage,
    mutation,
    days: windowDays,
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
      `Computed ${today} from run results, ${history.length} suite runs, ${monitors.length} monitor runs and ${deployments.length} deployment events (last ${windowDays} days), defect records, the profile plan and git. Targets come from the plan; "no data" means the source is missing, not that the KPI is fine.`,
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
