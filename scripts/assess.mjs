/**
 * Client ecosystem assessment (ADR 0018, #489): where the client is, where they should be and how
 * to get there — read-only and deterministic, in the client's house.
 *
 *   npx keystone assess [--repo <dir>]... [--client <c>] [--no-tracker] [--no-pdf]
 *
 * Reads the given repositories (default: this one) and, with a tracker adapter enabled, the client's
 * tickets; scores eleven dimensions with their evidence; lists missing integrations with the steps
 * to connect them; sizes the route. Writes reports/assessment.{md,html,pdf,json}, a profile seed
 * (reports/assessment.profile.json, for `npx keystone client new --from`) and keeps every run in
 * reports/assessment-history.jsonl so a re-run shows progress.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { integrationGaps, route, scoreDimensions } from './lib/assess-score.mjs';
import { nodeBin, packageArgs } from './lib/bin.mjs';
import { detectRepo, placeTools } from './lib/detect.mjs';
import { clientDir, projectRoot as root, singleClient } from './lib/project.mjs';
import { domainHealth } from './lib/market.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const all = (n) => argv.flatMap((a, i) => (a === `--${n}` ? [argv[i + 1]] : []));
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const json = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);

const client = opt('client') ?? (singleClient ? undefined : 'demo');
const workspace = clientDir(client ?? '');
const repos = (all('repo').length ? all('repo') : [root]).map((r) => detectRepo(path.resolve(r)));
// The landscape travels with the runtime (cli/data) and lives in the catalogue in the Keystone repository.
const landscapeFile = [
  path.join(import.meta.dirname, 'data/landscape.json'),
  path.join(import.meta.dirname, '../catalogue/landscape.json'),
].find(existsSync);
const landscape = landscapeFile ? json(landscapeFile, { branches: [] }) : { branches: [] };
// Keystone is the framework, not a tool to place; a Keystone client's coverage comes from its modules.
const placed = placeTools(
  repos.flatMap((r) => r.tools).filter((t) => t.tool !== 'Keystone'),
  landscape,
);
// Domain intelligence (#537, EVC-9): the health of the client's own tools from Keystone's market watch.
const healthFile = [
  path.join(import.meta.dirname, 'data/tool-health.json'),
  path.join(import.meta.dirname, '../catalogue/market/tool-health.json'),
].find(existsSync);
const toolHealth = healthFile ? json(healthFile, { tools: {} }) : { checkedAt: null, tools: {} };
const domain = domainHealth(placed, toolHealth.tools);
const capabilitiesFile = [
  path.join(import.meta.dirname, 'data/capabilities.json'),
  path.join(import.meta.dirname, '../catalogue/capabilities.json'),
].find(existsSync);
const capabilities = capabilitiesFile ? json(capabilitiesFile, { capabilities: [] }).capabilities : [];

// The client's own framework, when there is one: profile, modules, adapters, run policy, history.
// (moduleBranches: the landscape branches the client's built Keystone modules cover.)
const profile = json(path.join(workspace, 'profile.json'), {});
const modules = json(path.join(workspace, 'keystone.json'), { modules: [] }).modules ?? [];
const config = read(path.join(workspace, 'client.config.ts'));
const moduleBranches = landscape.branches
  .filter((b) =>
    capabilities.some((c) => c.key === b.capability && c.status === 'built' && modules.includes(c.module)),
  )
  .map((b) => b.name);
const has = (re) => re.test(config);
const enabled = {
  tracker: has(/['"]?(jira|github-issues|gitlab|gitea-issues|azure-boards|linear|redmine)['"]?\s*:/),
  secrets: has(/(vault|infisical|bitwarden|onepassword|keychain|aws-secrets|azure-key-vault|gcp-secret)/i),
  ci: repos.some((r) => r.ci.length),
  notifications: has(/['"]?(mattermost|ntfy|slack|teams|webhook)['"]?\s*:/),
  testManagement: has(/['"]?(kiwi-tcms|testlink|qase|xray|testrail|azure-test-plans)['"]?\s*:/),
  observability: has(/(opentelemetry|otel|newrelic|new-relic|datadog|dynatrace|grafana)/i),
};
const history = read(path.join(root, 'reports/history.jsonl'))
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .filter((h) => !client || h.client === client);

// The tracker, read through the client's own adapter (read-only), unless asked not to.
let tickets = { tracker: null };
if (!argv.includes('--no-tracker') && enabled.tracker) {
  const env = { ...process.env, KEYSTONE_ASSESS_TASK: '1', ...(client ? { CLIENT: client } : {}) };
  delete env.RUN_TRIGGER;
  spawnSync(
    nodeBin,
    packageArgs('@playwright/test', 'playwright', ['test', '--project=keystone-assess', '--reporter=line']),
    {
      cwd: root,
      env,
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  tickets = json(path.join(root, 'reports/assessment-tickets.json'), { tracker: null });
}

const dimensions = scoreDimensions({
  repos,
  placed,
  history,
  modules,
  moduleBranches,
  runPolicy: has(/runPolicy/) || modules.length > 0,
  gate: repos.some((r) => r.ciGate),
  piiCheck: repos.some((r) => r.ciPii),
  environments:
    Object.keys(profile.environments ?? {}).length ||
    (profile.environments?.length ?? 0) ||
    (config.match(/^\s{4}[a-z-]+: \{/gm) ?? []).length,
  services: repos.flatMap((r) => r.services),
  aiPolicy: profile.constraints?.aiEnabled,
});
const gaps = integrationGaps(enabled);
const plan = route(dimensions);
const scored = dimensions.filter((d) => d.score !== null);
const overall = scored.length
  ? Math.round((10 * scored.reduce((n, d) => n + d.score, 0)) / scored.length) / 10
  : null;
const risks = (profile.plan?.risks ?? [])
  .map((r) => ({ ...r, exposure: (r.likelihood ?? 0) * (r.impact ?? 0) }))
  .sort((a, b) => b.exposure - a.exposure);
const defects = json(path.join(workspace, 'defects.json'), { defects: [] }).defects.filter(
  (d) => !['closed', 'rejected'].includes(d.state),
);

// Progress against the previous run.
const historyFile = path.join(root, 'reports/assessment-history.jsonl');
const previous = read(historyFile)
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .at(-1);
const delta = (d) => {
  const before = previous?.scores?.[d.name];
  return before === undefined || before === null || d.score === null
    ? ''
    : d.score > before
      ? ` ▲ from ${before}`
      : d.score < before
        ? ` ▼ from ${before}`
        : '';
};

const at = new Date().toISOString();
const name = profile.client ?? client ?? path.basename(root);
const md = [
  `# QA/QE assessment — ${name}`,
  '',
  `${at.slice(0, 10)} · ${repos.length} repositor${repos.length === 1 ? 'y' : 'ies'} read · tracker ${tickets.tracker ?? 'not read'} · overall ${overall ?? '—'} of 5 (${scored.length} of ${dimensions.length} dimensions assessed)`,
  '',
  '## As-is and to-be',
  '',
  '| Dimension | Score | Target | Evidence |',
  '| --- | --- | --- | --- |',
  ...dimensions.map(
    (d) =>
      `| ${d.name} | ${d.score ?? 'not assessed'}${delta(d)} | ${d.target} | ${d.evidence}${d.score === null && d.question ? ` — ask: ${d.question}` : ''} |`,
  ),
  '',
  '## The route',
  '',
  `${plan.steps.length} steps, about ${plan.days} days of effort, largest gaps first:`,
  '',
  ...plan.steps.map((s, i) => `${i + 1}. **${s.dimension}** (${s.size}): ${s.text}`),
  '',
  '## Integrations to connect',
  '',
  ...(gaps.length ? gaps.map((g) => `- **${g.name}**: ${g.steps}`) : ['- None missing.']),
  '',
  '## What Keystone saw',
  '',
  ...repos.map(
    (r) =>
      `- **${r.name}**: ${r.files} files; ${
        Object.entries(r.languages)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([l, n]) => `${l} ${n}`)
          .join(', ') || 'no code'
      }; tests ${r.tests.files}; tools ${r.tools.map((t) => t.tool).join(', ') || 'none'}; CI ${r.ci.join(', ') || 'none'}; specs ${r.specs.length}; infrastructure ${r.iac.join(', ') || 'none'}`,
  ),
  ...(tickets.tracker
    ? [
        `- **Tracker (${tickets.tracker})**: ${tickets.total} tickets — ${Object.entries(tickets.byType ?? {})
          .map(([k, v]) => `${k} ${v}`)
          .join(', ')}; ${tickets.openBugs} open bugs`,
      ]
    : ['- **Tracker**: not read (no tracker adapter enabled, or --no-tracker)']),
  '',
  '## Tools in place, by QA/QE capability',
  '',
  ...placed.map((t) => `- ${t.tool}: ${t.branches.join(', ') || 'not in the landscape yet'} (${t.evidence})`),
  '',
  ...(modules.length ? [`- Keystone modules (${modules.join(', ')}): ${moduleBranches.join(', ')}`] : []),
  '',
  '## Domain signals',
  '',
  ...(domain.length
    ? [
        `Health of the tools in place, from Keystone's market watch (repositories read ${toolHealth.checkedAt?.slice(0, 10) ?? '—'}):`,
        '',
        ...domain.map((t) =>
          `- ${t.tool}: ${t.health}${t.release ? `, latest release ${t.release}${t.releasedAt ? ` (${t.releasedAt.slice(0, 10)})` : ''}` : ''}, last change ${t.pushedAt?.slice(0, 10) ?? '—'}${t.health === 'archived' || t.health === 'stale' ? ' — plan a replacement' : ''} ${t.url ?? ''}`.trimEnd(),
        ),
      ]
    : ['- No open-source tool in place that the market watch follows.']),
  '',
  '## Risks and open defects',
  '',
  ...(risks.length
    ? risks
        .slice(0, 8)
        .map((r) => `- ${r.id} (${r.domain}): ${r.risk} — exposure ${r.exposure}, owner ${r.owner ?? '—'}`)
    : ['- No product risks recorded in the profile.']),
  ...(defects.length
    ? [
        `- ${defects.length} open defects: ${defects.map((d) => `${d.id} ${d.severity ?? ''}`.trim()).join(', ')}`,
      ]
    : []),
  '',
  '## Not seen',
  '',
  '- Anything outside the repositories given and the tracker adapter; code quality and production behaviour come from their own adapters.',
  ...dimensions.filter((d) => d.score === null).map((d) => `- ${d.name}: ${d.question}`),
  '',
].join('\n');

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const html = `<!doctype html><html><head><meta charset="utf-8"><title>QA/QE assessment — ${esc(name)}</title><style>
body{font-family:Helvetica,Arial,sans-serif;color:#0f172a;max-width:980px;margin:24px auto;padding:0 16px;font-size:14px;line-height:1.5}
h1{color:#1e3a5f}h2{color:#1e3a5f;border-bottom:2px solid #0f766e;padding-bottom:4px}
table{border-collapse:collapse;width:100%}th{background:#1e3a5f;color:#fff;text-align:left;padding:6px}td{border-bottom:1px solid #e2e8f0;padding:6px;vertical-align:top}
.s1{background:#fee2e2}.s2{background:#fef3c7}.s3{background:#fef9c3}.s4,.s5{background:#dcfce7}.na{background:#f1f5f9}
</style></head><body>${md
  .split('\n')
  .map((l) => {
    if (l.startsWith('# ')) return `<h1>${esc(l.slice(2))}</h1>`;
    if (l.startsWith('## ')) return `<h2>${esc(l.slice(3))}</h2>`;
    if (l.startsWith('| Dimension'))
      return '<table><tr><th>Dimension</th><th>Score</th><th>Target</th><th>Evidence</th></tr>';
    if (l.startsWith('| ---')) return '';
    if (l.startsWith('| ')) {
      const c = l.slice(2, -2).split(' | ');
      const s = Number.parseInt(c[1], 10);
      return `<tr><td>${esc(c[0])}</td><td class="${Number.isNaN(s) ? 'na' : `s${s}`}">${esc(c[1])}</td><td>${esc(c[2])}</td><td>${esc(c[3])}</td></tr>`;
    }
    if (l === '') return '';
    return `<p>${esc(l).replaceAll(/\*\*([^*]+)\*\*/g, '<b>$1</b>')}</p>`;
  })
  .join('\n')
  .replace(/(<\/tr>)(?![\s\S]*<tr>)/, '$1</table>')}</body></html>`;

const out = path.join(root, 'reports');
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'assessment.md'), md);
writeFileSync(path.join(out, 'assessment.html'), html);
writeFileSync(
  path.join(out, 'assessment.json'),
  `${JSON.stringify({ at, client: name, overall, dimensions, gaps, route: plan, repos, tickets, risks, openDefects: defects.length, domain }, null, 2)}\n`,
);
// A profile seed: what the assessment saw, ready for the guided setup to confirm (#487).
const seed = {
  client: name,
  summary:
    profile.summary ?? `${name}: assessed ${at.slice(0, 10)}; describe the products and what is critical.`,
  environments: profile.environments ?? ['dev', 'qa', 'stage'],
  systems:
    profile.systems ??
    repos.flatMap((r) => r.services).map((s) => ({ name: s, kind: /api/.test(s) ? 'api' : 'web', urls: {} })),
  domains: profile.domains ?? [
    {
      name: 'core',
      risk: 'medium',
      systems: (profile.systems ?? []).map((s) => s.name).slice(0, 1),
      journeys: [],
    },
  ],
  facts: profile.facts ?? [],
  wants: profile.wants ?? [],
  constraints: {
    ...(profile.constraints ?? {}),
    existingTools: [
      ...new Set([
        ...(profile.constraints?.existingTools ?? []),
        ...placed.map((t) => t.tool.toLowerCase()).filter((t) => t !== 'keystone'),
      ]),
    ],
  },
};
writeFileSync(path.join(out, 'assessment.profile.json'), `${JSON.stringify(seed, null, 2)}\n`);
appendFileSync(
  historyFile,
  `${JSON.stringify({ at, client: name, overall, scores: Object.fromEntries(dimensions.map((d) => [d.name, d.score])) })}\n`,
);

if (!argv.includes('--no-pdf')) {
  try {
    const { chromium } = await import('@playwright/test');
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.pdf({
      path: path.join(out, 'assessment.pdf'),
      format: 'A4',
      printBackground: true,
      margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' },
    });
    await browser.close();
  } catch (e) {
    console.warn(`assess: PDF skipped (${String(e.message).split('\n')[0]})`);
  }
}
console.log(
  `assess: ${name} — overall ${overall ?? '—'} of 5, ${gaps.length} integration(s) to connect, route ${plan.days} days → reports/assessment.{md,html,pdf,json}, reports/assessment.profile.json`,
);
