/**
 * Keystone 360 dashboard (#542): one page with Keystone's quality health and everything happening
 * in the IP — plan and releases, requirements proven, code quality, CI, tests and tool parity,
 * delivery flow (DORA for the IP itself), product book, knowledge intake — past, present and
 * future, every number linked to its source. Deterministic (ADR 0011): read from the repository,
 * git and the GitHub and SonarQube REST APIs; a source that cannot be read shows how to get it.
 *
 *   npm run dashboard [-- --out <file>]   → reports/dashboard/keystone-360.html
 *
 * The client viewpoint (each framework's evidence center, #530) uses the same page parts.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tool } from './lib/bin.mjs';

const root = path.resolve(import.meta.dirname, '..');
const outArg = process.argv.indexOf('--out');
const out =
  outArg > 0
    ? path.resolve(process.argv[outArg + 1])
    : path.join(root, 'reports/dashboard/keystone-360.html');
const repoSlug = 'asirigunarathna/keystone-automation';
const sonarProject = 'asirigunarathna_keystone-automation';
const DAY = 86_400_000;
const now = Date.now();

/** Sources that could not be read, named on the page instead of showing as zero. */
const unread = [];
const safe = (fn, fallback, name) => {
  try {
    return fn();
  } catch (e) {
    if (name) unread.push(`${name}: ${String(e.message).split('\n')[0].slice(0, 120)}`);
    return fallback;
  }
};
const read = (file) => (existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), 'utf8') : '');
const sh = (cmd, args) =>
  execFileSync(tool(cmd), args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024,
  });
const gh = (route) => JSON.parse(sh('gh', ['api', route]));
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const days = (a, b) => (b - a) / DAY;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : undefined;
};

// ---- sources ------------------------------------------------------------------------------

const releases = safe(
  () =>
    sh('git', [
      'tag',
      '-l',
      'v*',
      '--sort=creatordate',
      '--format=%(refname:short) %(creatordate:iso-strict)',
    ])
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const [tag, date] = l.split(' ');
        return { tag, date: new Date(date) };
      }),
  [],
);

const milestones = safe(() => gh(`repos/${repoSlug}/milestones?state=all&per_page=50`), [], 'milestones');
const closedIssues = safe(
  () =>
    gh(`repos/${repoSlug}/issues?state=closed&since=${new Date(now - 28 * DAY).toISOString()}&per_page=100`),
  [],
  'closed cards',
).filter((i) => !i.pull_request && i.state_reason !== 'not_planned');
const pulls = safe(
  () => gh(`repos/${repoSlug}/pulls?state=closed&per_page=60&sort=updated&direction=desc`),
  [],
  'pull requests',
).filter((p) => p.merged_at);
const runs = safe(
  () => gh(`repos/${repoSlug}/actions/workflows/ci.yml/runs?per_page=30`).workflow_runs,
  [],
  'CI runs',
);

const sonar = safe(() => {
  const token = sh('security', [
    'find-generic-password',
    '-s',
    'sonarcloud-token',
    '-a',
    'asirigunarathna',
    '-w',
  ]).trim();
  const call = (route) =>
    JSON.parse(
      execFileSync(tool('curl'), ['-sf', '-u', `${token}:`, `https://sonarcloud.io/api/${route}`], {
        encoding: 'utf8',
      }),
    );
  return {
    gate: call(`qualitygates/project_status?projectKey=${sonarProject}&branch=dev`).projectStatus.status,
    issues: call(`issues/search?componentKeys=${sonarProject}&branch=dev&resolved=false&ps=1`).total,
  };
}, undefined);

const roadmap = read('docs/roadmap.md');
const statusLine = /\*\*(\d{1,6}) cards\*\* · ([^\n]{0,400})/.exec(roadmap);
const board = statusLine
  ? {
      total: Number(statusLine[1]),
      // "Not Started 72 · In Progress 3 · …": name, then its count after the last space.
      ...Object.fromEntries(
        statusLine[2].split(' · ').map((part) => {
          const at = part.lastIndexOf(' ');
          return [part.slice(0, at).trim(), Number(part.slice(at + 1))];
        }),
      ),
    }
  : undefined;

const srsRows = read('docs/product/srs.md')
  .split('\n')
  .map((l) => l.split('|').map((c) => c.trim()))
  .filter((c) => /^[A-Z]{3}-\d+$/.test(c[1] ?? ''));
const srsCount = (word) => srsRows.filter((c) => (c[3] ?? '').startsWith(word)).length;
const srsProof = /(\d{1,6})\/(\d{1,6}) claimed/.exec(
  safe(
    () =>
      execFileSync(process.execPath, [path.join(root, 'scripts/srs-status.mjs')], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }),
    '',
  ),
);

const junit = read('reports/junit.xml');
const tests = junit
  ? {
      total: [...junit.matchAll(/<testsuite\s[^>]{0,2000}\stests="(\d+)"/g)].reduce(
        (n, m) => n + Number(m[1]),
        0,
      ),
      failed: [...junit.matchAll(/<testsuite\s[^>]{0,2000}\sfailures="(\d+)"/g)].reduce(
        (n, m) => n + Number(m[1]),
        0,
      ),
    }
  : undefined;

const landscape = safe(() => JSON.parse(read('catalogue/landscape.json')), { branches: [] });
const toolsAll = landscape.branches.flatMap((b) => b.tools);
const level = (l) => toolsAll.filter((t) => t.level === l).length;

const book = safe(() => JSON.parse(read('docs/product/versions/index.json')).versions, []);
const brochure = safe(() => JSON.parse(read('docs/marketing/versions/index.json')).versions, []);
const knowledge = safe(
  () =>
    readdirSync(path.join(root, 'knowledge/sources')).map((f) => JSON.parse(read(`knowledge/sources/${f}`))),
  [],
);

// ---- measures -----------------------------------------------------------------------------

const leadTimes = pulls.map((p) => days(new Date(p.created_at), new Date(p.merged_at)) * 24);
const fixes = pulls.filter((p) => /^fix/i.test(p.title)).length;
const perWeek = closedIssues.length / 4;
const ciDone = runs.filter((r) => r.status === 'completed');
const ciOk = ciDone.filter((r) => r.conclusion === 'success').length;
const releasesLast30 = releases.filter((r) => now - r.date < 30 * DAY).length;
const open = milestones
  .filter((m) => m.state === 'open' && m.open_issues > 0 && /\(\d+\.\d+\.\d+\)/.test(m.title))
  .map((m) => ({ ...m, version: /\((\d+\.\d+\.\d+)\)/.exec(m.title)[1] }))
  .sort((a, b) => a.version.localeCompare(b.version, 'en', { numeric: true }));

// Future: each open release, in plan order, done when the cards before it and its own are closed.
let cumulative = 0;
const forecast = open.map((m) => {
  cumulative += m.open_issues;
  const weeks = perWeek ? cumulative / perWeek : undefined;
  return {
    title: m.title,
    url: m.html_url,
    done: m.closed_issues,
    total: m.open_issues + m.closed_issues,
    eta:
      weeks === undefined ? 'no throughput yet' : new Date(now + weeks * 7 * DAY).toISOString().slice(0, 10),
  };
});

// ---- page ---------------------------------------------------------------------------------

const tile = (label, value, note, href, tone = '') =>
  `<a class="tile ${tone}" href="${esc(href)}"><b>${esc(value)}</b><span>${esc(label)}</span><i>${esc(note)}</i></a>`;
const bars = (values, labels, max = Math.max(1, ...values)) =>
  `<svg viewBox="0 0 ${values.length * 22} 80" class="bars">${values
    .map(
      (v, i) =>
        `<rect x="${i * 22 + 3}" y="${70 - (v / max) * 62}" width="16" height="${(v / max) * 62}" rx="2"><title>${esc(labels[i])}: ${v}</title></rect>`,
    )
    .join('')}</svg>`;
const weekOf = (d) => Math.floor((now - d) / (7 * DAY));
const weekly = (dates, weeks = 8) =>
  Array.from({ length: weeks }, (_, i) => dates.filter((d) => weekOf(d) === weeks - 1 - i).length);

const merged = pulls.map((p) => new Date(p.merged_at).getTime());
const ciStrip = ciDone
  .slice()
  .reverse()
  .map(
    (r) =>
      `<a href="${esc(r.html_url)}" class="dot ${r.conclusion === 'success' ? 'ok' : 'bad'}" title="${esc(r.head_branch)} · ${esc(r.conclusion)} · ${esc(r.created_at.slice(0, 10))}"></a>`,
  )
  .join('');

const present = [
  tile(
    'requirements proven by tests',
    srsProof ? `${srsProof[1]}/${srsProof[2]}` : '—',
    `${srsCount('Built')} built · ${srsCount('Partial')} partial · ${srsCount('Missing')} missing`,
    'docs/product/srs.md',
    srsProof && srsProof[1] === srsProof[2] ? 'good' : 'warn',
  ),
  tile(
    'SonarQube (dev)',
    sonar ? `${sonar.issues} issues` : '—',
    sonar ? `quality gate ${sonar.gate}` : 'needs the sonarcloud-token in the Keychain',
    `https://sonarcloud.io/project/overview?id=${sonarProject}`,
    sonar && sonar.issues === 0 && sonar.gate === 'OK' ? 'good' : 'warn',
  ),
  tile(
    'tests in the last run',
    tests ? tests.total : '—',
    tests ? `${tests.failed} failed` : 'run npm test',
    'reports/html/index.html',
    tests && !tests.failed ? 'good' : 'warn',
  ),
  tile(
    'CI success (last 30 runs)',
    ciDone.length ? `${Math.round((ciOk / ciDone.length) * 100)}%` : '—',
    `${ciOk} of ${ciDone.length}`,
    `https://github.com/${repoSlug}/actions`,
    ciDone.length && ciOk === ciDone.length ? 'good' : 'warn',
  ),
  tile(
    'cards',
    board ? board.total : '—',
    board
      ? `${board.Done ?? 0} done · ${board['In Progress'] ?? 0} in progress · ${board['Not Started'] ?? 0} not started`
      : 'run npm run roadmap',
    'https://github.com/users/asirigunarathna/projects/1',
  ),
  tile(
    'tools in the landscape',
    toolsAll.length,
    `${landscape.branches.length} branches · ${level('P3')} at P3 · ${level('P1')} at P1`,
    'docs/product/capabilities.md',
  ),
];
const flow = [
  tile(
    'releases in 30 days',
    releasesLast30,
    `latest ${releases.at(-1)?.tag ?? '—'}`,
    `https://github.com/${repoSlug}/releases`,
  ),
  tile(
    'PR lead time (median)',
    leadTimes.length ? `${median(leadTimes).toFixed(1)} h` : '—',
    `${pulls.length} merged PRs`,
    `https://github.com/${repoSlug}/pulls?q=is%3Amerged`,
  ),
  tile(
    'fix share of merged PRs',
    pulls.length ? `${Math.round((fixes / pulls.length) * 100)}%` : '—',
    'change failure proxy',
    `https://github.com/${repoSlug}/pulls?q=is%3Amerged+fix`,
  ),
  tile(
    'cards closed per week',
    perWeek.toFixed(1),
    'last 4 weeks',
    `https://github.com/${repoSlug}/issues?q=is%3Aclosed`,
  ),
];
const minds = [
  tile(
    'product book',
    `v${book[0]?.version ?? '—'}`,
    `${book.length} versions archived`,
    'docs/product/versions/index.json',
  ),
  tile(
    'sales brochure',
    `v${brochure[0]?.version ?? '—'}`,
    `${brochure.length} versions archived`,
    'docs/marketing/versions/index.json',
  ),
  tile(
    'knowledge sources',
    knowledge.length,
    `${knowledge.reduce((n, s) => n + s.terms.filter((t) => !t.inBook).length, 0)} terms new to the book`,
    'knowledge/proposals',
  ),
];

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Keystone 360</title><style>
:root{--bg:#f8fafc;--card:#fff;--ink:#0f172a;--muted:#64748b;--brand:#1e3a5f;--teal:#0f766e;--good:#15803d;--warn:#b45309;--bad:#b91c1c;--line:#e2e8f0}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--card:#111a2e;--ink:#e2e8f0;--muted:#94a3b8;--line:#1e293b}}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,-apple-system,Segoe UI,Helvetica,Arial,sans-serif}
header{background:var(--brand);color:#fff;padding:18px 24px}header h1{margin:0;font-size:22px}header p{margin:4px 0 0;opacity:.8}
main{max-width:1200px;margin:0 auto;padding:16px}h2{font-size:15px;text-transform:uppercase;letter-spacing:.06em;color:var(--teal);margin:22px 0 10px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.tile{display:block;background:var(--card);border:1px solid var(--line);border-top:3px solid var(--teal);border-radius:8px;padding:12px;color:inherit;text-decoration:none}
.tile:hover{border-color:var(--teal)}.tile b{display:block;font-size:24px}.tile span{display:block;font-weight:600}.tile i{display:block;color:var(--muted);font-style:normal;font-size:12px;margin-top:2px}
.tile.good{border-top-color:var(--good)}.tile.warn{border-top-color:var(--warn)}
.panel{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px}
.bars{width:100%;height:90px}.bars rect{fill:var(--teal)}
.dot{display:inline-block;width:12px;height:12px;border-radius:3px;margin:2px}.dot.ok{background:var(--good)}.dot.bad{background:var(--bad)}
table{width:100%;border-collapse:collapse}td,th{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left}th{color:var(--muted);font-weight:600}
.bar{height:8px;background:var(--line);border-radius:4px;overflow:hidden}.bar>i{display:block;height:100%;background:var(--teal)}
a{color:var(--teal)}.two{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media (max-width:760px){.two{grid-template-columns:1fr}}
</style></head><body>
<header><h1>Keystone 360</h1><p>QA/QE health and everything happening in the IP · generated ${new Date(now).toISOString().slice(0, 16).replace('T', ' ')} UTC</p></header>
<main>
<h2>Now</h2><div class="grid">${present.join('')}</div>
<h2>Delivery flow (DORA for the IP)</h2><div class="grid">${flow.join('')}</div>
<h2>Past</h2><div class="two">
<div class="panel"><b>Merged pull requests per week</b>${bars(
  weekly(merged),
  Array.from({ length: 8 }, (_, i) => `${7 - i} weeks ago`),
)}</div>
<div class="panel"><b>CI runs, oldest to newest</b><div>${ciStrip || 'no runs read'}</div><b>Releases</b><div>${releases.map((r) => `<a href="https://github.com/${repoSlug}/releases/tag/${esc(r.tag)}">${esc(r.tag)}</a> <small>${esc(r.date.toISOString().slice(0, 10))}</small>`).join(' · ')}</div></div>
</div>
<h2>Future: plan and forecast</h2><div class="panel"><table><tr><th>Release</th><th>Progress</th><th>Cards</th><th>Forecast at the current pace</th></tr>
${forecast.map((f) => `<tr><td><a href="${esc(f.url)}">${esc(f.title)}</a></td><td><div class="bar"><i style="width:${f.total ? Math.round((f.done / f.total) * 100) : 0}%"></i></div></td><td>${f.done}/${f.total}</td><td>${esc(f.eta)}</td></tr>`).join('')}
</table></div>
<h2>Product thinking</h2><div class="grid">${minds.join('')}</div>
<div class="panel" style="margin-top:10px"><b>Book versions</b><table>${book.map((v) => `<tr><td>v${esc(v.version)}</td><td>${esc(v.date)}</td><td>${esc(v.change)}</td></tr>`).join('')}</table></div>
${unread.length ? `<h2>Sources not read</h2><div class="panel">${unread.map((u) => `<div>${esc(u)}</div>`).join('')}</div>` : ''}
</main></body></html>`;

mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(
  `${path.relative(root, out)}: ${present.length + flow.length + minds.length} tiles, ${forecast.length} releases forecast`,
);
