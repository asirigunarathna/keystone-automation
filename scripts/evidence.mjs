/**
 * Evidence center (#530): the client's own evidence — runs, defects, deployments, KPIs — as
 * baseline vs now, trends and deterministic forecasts with intervals, and a dataset for the client's
 * BI. Reads files in this repository only and sends nothing anywhere: Keystone is not a SaaS.
 *
 *   npx keystone evidence [--client <c>] [--ahead 5]
 *
 * Writes reports/evidence.{md,html,json} and the dataset reports/evidence/*.csv (runs, KPI series,
 * forecasts, defects, deployments) for Metabase, Superset, Power BI or a spreadsheet.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { baselineVsNow, forecast, timeToTarget } from './lib/forecast.mjs';
import { clientDir, projectRoot as root, singleClient } from './lib/project.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const lines = (f) =>
  read(f)
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
const client = opt('client') ?? (singleClient ? undefined : 'demo');
const workspace = clientDir(client ?? '');
const ahead = Number(opt('ahead') ?? 5);

const runs = lines(path.join(root, 'reports/history.jsonl'))
  .filter((r) => !client || r.client === client)
  .sort((a, b) => a.at.localeCompare(b.at));
const defects = JSON.parse(read(path.join(workspace, 'defects.json')) || '{"defects":[]}').defects;
const deployments = lines(path.join(root, 'reports/deployments.jsonl')).filter(
  (d) => !client || d.client === client,
);
const assessments = lines(path.join(root, 'reports/assessment-history.jsonl'));

const round = (v, d = 1) =>
  v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 10 ** d) / 10 ** d;
const series = runs.map((r, i) => {
  const c = r.counts ?? {};
  const executed = (c.passed ?? 0) + (c.failed ?? 0) + (c.flaky ?? 0);
  return {
    run: i + 1,
    at: r.at,
    env: r.env,
    trigger: r.trigger ?? '',
    status: r.status,
    passed: c.passed ?? 0,
    failed: c.failed ?? 0,
    flaky: c.flaky ?? 0,
    pass_percent: executed ? round((100 * ((c.passed ?? 0) + (c.flaky ?? 0))) / executed) : null,
    flaky_percent: executed ? round((100 * (c.flaky ?? 0)) / executed, 2) : null,
    duration_minutes: round((r.durationMs ?? 0) / 60000, 2),
  };
});
// Open defects per day from their opened and closed dates.
const days = [
  ...new Set([
    ...defects.map((d) => d.opened),
    ...defects.map((d) => d.closed).filter(Boolean),
    new Date().toISOString().slice(0, 10),
  ]),
].sort((a, b) => a.localeCompare(b));
const openByDay = days.map((day) => ({
  day,
  open: defects.filter((d) => d.opened <= day && (!d.closed || d.closed > day)).length,
}));

const KPIS = [
  {
    key: 'pass_percent',
    name: 'Pass rate per run, %',
    better: 'higher',
    target: 98,
    min: 0,
    max: 100,
    values: series.map((s) => s.pass_percent).filter((v) => v !== null),
  },
  {
    key: 'flaky_percent',
    name: 'Flaky executions per run, %',
    better: 'lower',
    target: 2,
    min: 0,
    max: 100,
    values: series.map((s) => s.flaky_percent).filter((v) => v !== null),
  },
  {
    key: 'duration_minutes',
    name: 'Run duration, minutes',
    better: 'lower',
    target: 10,
    min: 0,
    max: Infinity,
    values: series.map((s) => s.duration_minutes),
  },
  {
    key: 'open_defects',
    name: 'Open defects per day',
    better: 'lower',
    target: 0,
    min: 0,
    max: Infinity,
    values: openByDay.map((d) => d.open),
    unit: 'day',
  },
];
const kpis = KPIS.map((k) => {
  const bvn = baselineVsNow(k.values);
  const fc = forecast(k.values, { ahead, min: k.min, max: k.max });
  const ttt = timeToTarget(k.values, k.target, k.better);
  // The verdict is against the target, not the direction: more defects found early is detection, not decline.
  const onTarget =
    bvn.now === null ? null : k.better === 'higher' ? bvn.now >= k.target : bvn.now <= k.target;
  const width = fc.reliable ? fc.points[0].high - fc.points[0].low : 0;
  const confidence = !fc.reliable
    ? 'none'
    : width > Math.max(10, Math.abs(bvn.now ?? 0) * 0.25)
      ? 'low (noisy history)'
      : 'usable';
  return { ...k, points: k.values.length, ...bvn, onTarget, confidence, forecast: fc, toTarget: ttt };
});

const baseline = assessments[0];
const latest = assessments.at(-1);
const at = new Date().toISOString();
const name =
  client ?? JSON.parse(read(path.join(workspace, 'profile.json')) || '{}').client ?? path.basename(root);
const fmt = (v) => (v === null || v === undefined ? '—' : String(round(v, 2)));
const unitOf = (k) => k.unit ?? 'run';
const md = [
  `# Evidence center — ${name}`,
  '',
  `${at.slice(0, 10)} · ${runs.length} runs · ${defects.length} defects · ${deployments.length} deployments · everything read from this repository; nothing sent anywhere.`,
  '',
  '## Before and after',
  '',
  baseline
    ? `Assessment baseline ${baseline.at.slice(0, 10)}: overall ${baseline.overall ?? '—'} of 5; latest ${latest.at.slice(0, 10)}: ${latest.overall ?? '—'} of 5.`
    : 'No assessment yet: run npx keystone assess to record the baseline.',
  '',
  '| KPI | Baseline | Now | Change | Target | Verdict | Forecast (next) | 95% interval | Confidence | To target |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ...kpis.map((k) => {
    const next = k.forecast.reliable ? k.forecast.points[0] : undefined;
    const to = k.toTarget.reached
      ? 'met'
      : k.toTarget.steps !== undefined
        ? `about ${k.toTarget.steps} ${unitOf(k)}s`
        : k.toTarget.reason;
    const arrow =
      k.change === null
        ? '—'
        : k.change > 0
          ? `▲ ${fmt(k.change)}`
          : k.change < 0
            ? `▼ ${fmt(-k.change)}`
            : '=';
    const verdict = k.onTarget === null ? '—' : k.onTarget ? 'on target' : 'off target';
    return `| ${k.name} | ${fmt(k.baseline)} | ${fmt(k.now)} | ${arrow} | ${k.better === 'higher' ? '≥' : '≤'} ${k.target} | ${verdict} | ${next ? fmt(next.value) : k.forecast.reason} | ${next ? `${fmt(next.low)}–${fmt(next.high)}` : '—'} | ${k.confidence} | ${to} |`;
  }),
  '',
  '## Dataset for your BI',
  '',
  '`reports/evidence/` — runs.csv, kpi-series.csv, forecasts.csv, defects.csv, deployments.csv: load them into Metabase, Superset, Power BI or a spreadsheet.',
  '',
  '## How the numbers are made',
  '',
  '- Baseline is the mean of the first runs (up to five), now the mean of the last; forecasts are least-squares trends with 95% prediction intervals; a series shorter than five points gets no forecast.',
  '- Nothing leaves this repository; an anonymised benchmark export, when there is one, is reviewed by you before it is sent.',
  '',
].join('\n');

const csv = (rows) => {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v) =>
    v === null || v === undefined
      ? ''
      : /[",\n]/.test(String(v))
        ? `"${String(v).replaceAll('"', '""')}"`
        : String(v);
  return `${cols.join(',')}\n${rows.map((r) => cols.map((c) => cell(r[c])).join(',')).join('\n')}\n`;
};
const dir = path.join(root, 'reports/evidence');
mkdirSync(dir, { recursive: true });
writeFileSync(path.join(dir, 'runs.csv'), csv(series));
writeFileSync(
  path.join(dir, 'kpi-series.csv'),
  csv(kpis.flatMap((k) => k.values.map((value, i) => ({ kpi: k.key, name: k.name, point: i + 1, value })))),
);
writeFileSync(
  path.join(dir, 'forecasts.csv'),
  csv(
    kpis.flatMap((k) =>
      k.forecast.reliable
        ? k.forecast.points.map((p) => ({
            kpi: k.key,
            name: k.name,
            step: p.step,
            value: round(p.value, 2),
            low: round(p.low, 2),
            high: round(p.high, 2),
          }))
        : [],
    ),
  ),
);
writeFileSync(
  path.join(dir, 'defects.csv'),
  csv(
    defects.map((d) => ({
      id: d.id,
      title: d.title,
      state: d.state,
      severity: d.severity ?? '',
      found_in: d.foundIn ?? '',
      opened: d.opened,
      closed: d.closed ?? '',
      ticket: d.ticket?.url ?? '',
    })),
  ),
);
writeFileSync(
  path.join(dir, 'deployments.csv'),
  csv(
    deployments.map((d) => ({
      at: d.at,
      env: d.env,
      status: d.status,
      kind: d.kind ?? '',
      commit: d.commit ?? '',
    })),
  ),
);
writeFileSync(
  path.join(root, 'reports/evidence.json'),
  `${JSON.stringify({ at, client: name, runs: runs.length, defects: defects.length, deployments: deployments.length, baseline: baseline ?? null, latest: latest ?? null, kpis: kpis.map((k) => Object.fromEntries(Object.entries(k).filter(([key]) => key !== 'values'))) }, null, 2)}\n`,
);
writeFileSync(path.join(root, 'reports/evidence.md'), md);
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
writeFileSync(
  path.join(root, 'reports/evidence.html'),
  `<!doctype html><html><head><meta charset="utf-8"><title>Evidence center — ${esc(name)}</title><style>body{font-family:Helvetica,Arial,sans-serif;max-width:1000px;margin:24px auto;padding:0 16px;color:#0f172a}h1,h2{color:#1e3a5f}table{border-collapse:collapse;width:100%;font-size:13px}th{background:#1e3a5f;color:#fff;text-align:left;padding:6px}td{border-bottom:1px solid #e2e8f0;padding:6px}</style></head><body>${md
    .split('\n')
    .map((l) =>
      l.startsWith('# ')
        ? `<h1>${esc(l.slice(2))}</h1>`
        : l.startsWith('## ')
          ? `<h2>${esc(l.slice(3))}</h2>`
          : l.startsWith('| KPI')
            ? `<table><tr>${l
                .slice(2, -2)
                .split(' | ')
                .map((c) => `<th>${esc(c)}</th>`)
                .join('')}</tr>`
            : l.startsWith('| ---')
              ? ''
              : l.startsWith('| ')
                ? `<tr>${l
                    .slice(2, -2)
                    .split(' | ')
                    .map((c) => `<td>${esc(c)}</td>`)
                    .join('')}</tr>`
                : l
                  ? `<p>${esc(l)}</p>`
                  : '',
    )
    .join('\n')
    .replace(/(<\/tr>)(?![\s\S]*<tr>)/, '$1</table>')}</body></html>`,
);
console.log(
  `evidence: ${name} — ${runs.length} runs, ${kpis.filter((k) => k.forecast.reliable).length} of ${kpis.length} KPIs forecast → reports/evidence.{md,html,json}, reports/evidence/*.csv`,
);
