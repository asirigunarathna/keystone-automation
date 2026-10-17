/**
 * Results import (#199): results from other tools join the Keystone run summary, so a client's
 * kept tools (Cypress, Selenium, JMeter, Newman, pytest via JUnit; k6; ZAP) report in one place.
 * Deterministic, no dependencies.
 *
 *   npm run import:results -- junit <file.xml> [--name cypress]
 *   npm run import:results -- k6 <summary-export.json> [--name checkout-load] [--p95 800]
 *   npm run import:results -- zap <zap.json> [--fail-on high]
 *   npm run import:results -- keystone <results.json> [--name cypress]   (a native bridge's run)
 *   npm run import:results -- newman|bruno|hurl <report.json> [--name n]  (each assertion a step, #501)
 *
 * Writes reports/imported/<name>.json (suites in the results model) and merges counts and
 * failures into reports/summary.json and summary.md.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';

const [format, file, ...argv] = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const FORMATS = ['junit', 'k6', 'zap', 'keystone', 'newman', 'bruno', 'hurl'];
if (!FORMATS.includes(format) || !file) {
  console.error(`Usage: npm run import:results -- ${FORMATS.join('|')} <file> [--name n]`);
  process.exit(1);
}
const reports = path.resolve(opt('reports') ?? path.join(root, 'reports'));
const name = opt('name') ?? path.basename(file).replace(/\.[^.]+$/, '');
const text = readFileSync(path.resolve(file), 'utf8');

const attr = (tag, a) => tag.match(new RegExp(`\\s${a}="([^"]*)"`))?.[1];
const unxml = (s = '') =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
const kase = (id, title, status, durationMs, message, metrics = []) => ({
  id,
  title,
  tags: [],
  requirements: [],
  status,
  durationMs: Math.max(0, Math.round(durationMs)),
  retries: 0,
  ...(message ? { error: { message } } : {}),
  steps: [],
  metrics,
  artifacts: [],
});

function junit(xml) {
  const suites = [];
  for (const s of xml.matchAll(/<testsuite\b([^>]*)>([\s\S]*?)<\/testsuite>/g)) {
    const suiteName = unxml(attr(s[1], 'name') ?? name);
    const cases = [];
    for (const c of s[2].matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const body = c[2] ?? '';
      const failure = body.match(/<(failure|error)\b([^>]*)(?:\/>|>([\s\S]*?)<\/\1>)/);
      const skipped = /<skipped\b/.test(body);
      const title = unxml(attr(c[1], 'name') ?? 'unnamed');
      const message = failure
        ? unxml(attr(failure[2], 'message') ?? failure[3]?.trim().split('\n')[0] ?? failure[1])
        : undefined;
      cases.push(
        kase(
          `${suiteName}::${title}`,
          title,
          failure ? 'failed' : skipped ? 'skipped' : 'passed',
          Number(attr(c[1], 'time') ?? 0) * 1000,
          message,
        ),
      );
    }
    suites.push({ id: `${name}:${suiteName}`, name: suiteName, module: `import:${name}`, cases });
  }
  return suites;
}

function k6(json) {
  const m = JSON.parse(json).metrics;
  const d = m.http_req_duration ?? {};
  const p95 = d['p(95)'] ?? 0;
  const errorRate = m.http_req_failed?.value ?? 0;
  const budget = opt('p95') ? Number(opt('p95')) : undefined;
  const over = [
    budget !== undefined && p95 > budget && `p95 ${Math.round(p95)} ms over ${budget}`,
    errorRate > 0.01 && `error rate ${(errorRate * 100).toFixed(2)}%`,
  ].filter(Boolean);
  const metrics = [
    {
      name: `perf.${name}.p95`,
      value: Math.round(p95 * 10) / 10,
      unit: 'ms',
      ...(budget ? { budget: { max: budget } } : {}),
    },
    { name: `perf.${name}.error-rate`, value: errorRate, unit: 'ratio', budget: { max: 0.01 } },
    { name: `perf.${name}.rps`, value: Math.round((m.http_reqs?.rate ?? 0) * 10) / 10, unit: 'req/s' },
  ];
  return [
    {
      id: `${name}:k6`,
      name,
      module: 'import:k6',
      cases: [
        kase(
          `${name}::load`,
          `${name} under load`,
          over.length ? 'failed' : 'passed',
          0,
          over.join('; '),
          metrics,
        ),
      ],
    },
  ];
}

function zap(json) {
  const RISK = ['info', 'low', 'medium', 'high'];
  const failOn = RISK.indexOf(opt('fail-on') ?? 'high');
  const alerts = JSON.parse(json).site.flatMap((s) => s.alerts);
  const cases = alerts.map((a) =>
    kase(
      `zap::${a.pluginid}`,
      `${a.alert} (${a.pluginid})`,
      Number(a.riskcode) >= failOn ? 'failed' : 'passed',
      0,
      Number(a.riskcode) >= failOn ? `${RISK[a.riskcode]} risk on ${a.count} URLs` : undefined,
    ),
  );
  return [{ id: `${name}:zap`, name, module: 'import:zap', cases }];
}

/** Results already in Keystone's model, from a native bridge (Cypress #72): steps, tags and evidence kept. */
const keystone = (json) => JSON.parse(json).suites;

// API tools (#501): each request is a case, each assertion a step with its expected and actual.
const TAG = /@[\w:./-]+/g;
const firstLine = (s = '') =>
  String(s)
    .split('\n')
    .find((l) => l.trim()) ?? '';
const step = (title, error) => ({
  title,
  status: error ? 'failed' : 'passed',
  durationMs: 0,
  expected: title,
  actual: error ? firstLine(error) : 'as expected',
  ...(error ? { error: { message: firstLine(error) } } : {}),
  steps: [],
});
const apiCase = (id, title, steps, durationMs, metrics = []) => {
  const tags = [...new Set(title.match(TAG) ?? [])];
  const failed = steps.find((x) => x.status === 'failed');
  return {
    id,
    title,
    tags,
    testCaseId: tags.find((t) => t.startsWith('@tc:'))?.slice(4),
    requirements: tags.filter((t) => t.startsWith('@req:')).map((t) => t.slice(5)),
    status: failed ? 'failed' : 'passed',
    durationMs: Math.max(0, Math.round(durationMs ?? 0)),
    retries: 0,
    ...(failed ? { error: { message: `${failed.title}: ${failed.actual}` } } : {}),
    steps,
    metrics,
    artifacts: [],
  };
};

/** Newman's JSON reporter (-r json): executions with their assertions and response time. */
function newman(json) {
  const cases = JSON.parse(json).run.executions.map((e, i) => {
    const title = e.item?.name ?? `request ${i + 1}`;
    const steps = (e.assertions ?? [])
      .filter((a) => !a.skipped)
      .map((a) => step(a.assertion, a.error?.message));
    const time = e.response?.responseTime ?? 0;
    return apiCase(`${name}::${title}`, title, steps, time, [
      { name: `api.${name}.response-time`, value: time, unit: 'ms' },
    ]);
  });
  return [{ id: `${name}:newman`, name, module: 'api', layer: 'newman', cases }];
}

/** Bruno's JSON reporter (bru run --reporter-json): assertions and tests per request. */
function bruno(json) {
  const report = JSON.parse(json);
  const results = (Array.isArray(report) ? report : [report]).flatMap((r) => r.results ?? []);
  const cases = results.map((r, i) => {
    const title = r.name ?? r.test?.filename ?? `request ${i + 1}`;
    const steps = [
      ...(r.assertionResults ?? []).map((a) =>
        step(`${a.lhsExpr} ${a.rhsExpr}`, a.status === 'pass' ? undefined : (a.error ?? 'assertion failed')),
      ),
      ...(r.testResults ?? []).map((t) =>
        step(t.description, t.status === 'pass' ? undefined : (t.error ?? 'test failed')),
      ),
    ];
    // Bruno marks a request "pass" when it ran; the assertions and tests decide here.
    if (r.error) steps.push(step('request', r.error));
    return apiCase(`${name}::${title}`, title, steps, (r.runDuration ?? 0) * 1000);
  });
  return [{ id: `${name}:bruno`, name, module: 'api', layer: 'bruno', cases }];
}

/** Hurl's JSON report (--report-json <dir>/report.json): a file per case, an entry and its asserts per step. */
function hurl(json) {
  const cases = JSON.parse(json).map((f) => {
    const steps = (f.entries ?? []).flatMap((e, i) =>
      (e.asserts ?? []).map((a) =>
        step(`entry ${i + 1}, line ${a.line}`, a.success ? undefined : (a.message ?? 'assert failed')),
      ),
    );
    const title = f.filename ?? 'hurl file';
    return apiCase(`${name}::${title}`, title, steps, f.time);
  });
  return [{ id: `${name}:hurl`, name, module: 'api', layer: 'hurl', cases }];
}

const suites = { junit, k6, zap, keystone, newman, bruno, hurl }[format](text);
mkdirSync(path.join(reports, 'imported'), { recursive: true });
writeFileSync(
  path.join(reports, 'imported', `${name}.json`),
  JSON.stringify({ source: format, file, suites }, null, 2),
);

// Merge into the run summary people and agents read first.
const cases = suites.flatMap((s) => s.cases);
const count = (st) => cases.filter((c) => c.status === st).length;
const summaryFile = path.join(reports, 'summary.json');
const summary = existsSync(summaryFile)
  ? JSON.parse(readFileSync(summaryFile, 'utf8'))
  : { status: 'passed', counts: { passed: 0, failed: 0, flaky: 0, skipped: 0 }, failures: [] };
summary.imported = [
  ...(summary.imported ?? []).filter((i) => i.name !== name),
  { name, format, passed: count('passed'), failed: count('failed'), skipped: count('skipped') },
];
summary.counts.passed += count('passed');
summary.counts.failed += count('failed');
summary.counts.skipped += count('skipped');
for (const c of cases.filter((x) => x.status === 'failed').slice(0, 10))
  summary.failures.push({
    title: c.title,
    project: `import:${name}`,
    location: file,
    error: c.error?.message ?? '',
  });
if (count('failed')) summary.status = 'failed';
writeFileSync(summaryFile, JSON.stringify(summary, null, 2));
const md = path.join(reports, 'summary.md');
const line = `Imported ${name} (${format}): ${count('passed')} passed · ${count('failed')} failed · ${count('skipped')} skipped`;
writeFileSync(
  md,
  `${existsSync(md) ? readFileSync(md, 'utf8') : ''}\n${line}\n${cases
    .filter((c) => c.status === 'failed')
    .slice(0, 10)
    .map((c) => `- ✗ ${c.title}: ${c.error?.message ?? ''}`)
    .join('\n')}\n`,
);
console.log(line);
