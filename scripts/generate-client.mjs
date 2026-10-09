/**
 * Profile-driven framework generator (#295): a client's needs and wants in, their framework out.
 * Deterministic (ADR 0011): the same profile always produces the same files; no AI is involved.
 *
 *   npm run ks -- init --profile <profile.json> [--out clients] [--force]
 *
 * Reads the QA/QE rule base (rules/*.json) and the capability catalogue (catalogue/capabilities.json),
 * then writes clients/<name>/:
 *   profile.json         the input, kept for regeneration
 *   keystone.json        selected modules and adapters
 *   client.config.ts     environments, module budgets, run policy
 *   domains/<domain>/    ui, flows, api, data, tests/web, tests/api, with .scaffold.ts starters
 *   TEST-STRATEGY.md     applicable rules, test matrix, chosen tools with reasons, gaps
 * Hand-written files are never overwritten; TEST-STRATEGY.md and keystone.json are regenerated
 * (keystone.json only with --force once edited by hand). Scaffolds are not tests until renamed to
 * .spec.ts, so nothing hollow ever runs (TQA-001).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const root = path.resolve(import.meta.dirname, '..');
const FACTS = [
  'ui',
  'api',
  'openapi',
  'mobile',
  'performance-critical',
  'accessibility-required',
  'regulated',
  'personal-data',
  'multi-environment',
  'legacy-suite',
  'microservices',
  'events',
  'ai-enabled',
  'frequent-releases',
];
const kebab = z.string().regex(/^[a-z][a-z0-9-]*$/);

export const profileSchema = z.strictObject({
  client: kebab,
  summary: z.string().min(10),
  facts: z.array(z.enum(FACTS)).default([]),
  environments: z.array(kebab).min(1),
  systems: z
    .array(
      z.strictObject({
        name: kebab,
        kind: z.enum(['web', 'api', 'mobile', 'events']),
        /** Base URL per environment. */
        urls: z.record(kebab, z.url()).default({}),
        openapi: z.string().optional(),
      }),
    )
    .min(1),
  domains: z
    .array(
      z.strictObject({
        name: kebab,
        risk: z.enum(['high', 'medium', 'low']),
        systems: z.array(kebab).min(1),
        journeys: z.array(z.string().min(3)).default([]),
      }),
    )
    .min(1),
  wants: z.array(z.string()).min(1),
  constraints: z
    .strictObject({
      existingTools: z.array(z.string()).default([]),
      ci: z
        .enum(['github-actions', 'azure-devops', 'gitlab', 'jenkins', 'bitbucket', 'none'])
        .default('github-actions'),
      aiEnabled: z.boolean().default(false),
    })
    .default({ existingTools: [], ci: 'github-actions', aiEnabled: false }),
  cadence: z.enum(['continuous', 'daily', 'weekly', 'monthly']).default('weekly'),
});

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

function loadRules() {
  const dir = path.join(root, 'rules');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .flatMap((f) => {
      const { area, rules } = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
      return rules.map((r) => ({ ...r, area }));
    });
}

const applies = (rule, facts) => {
  const w = rule.appliesWhen;
  if (!w) return true;
  if (w.all && !w.all.every((f) => facts.has(f))) return false;
  if (w.any && !w.any.some((f) => facts.has(f))) return false;
  return true;
};

/** Facts implied by the profile's systems and constraints, merged with the stated ones. */
function deriveFacts(p) {
  const facts = new Set(p.facts);
  for (const s of p.systems) {
    if (s.kind === 'web') facts.add('ui');
    if (s.kind === 'api') facts.add('api');
    if (s.kind === 'mobile') facts.add('mobile');
    if (s.kind === 'events') facts.add('events');
    if (s.openapi) facts.add('openapi');
  }
  if (p.environments.length > 1) facts.add('multi-environment');
  if (p.constraints.aiEnabled) facts.add('ai-enabled');
  if (p.constraints.existingTools.length) facts.add('legacy-suite');
  if (['continuous', 'daily'].includes(p.cadence)) facts.add('frequent-releases');
  return facts;
}

/** Default tool unless the client already runs a listed alternative (augment before replacing, DEL-002). */
/** Keystone's module covers a capability only when it is built and the client is not keeping its own tool. */
const usesKeystone = (cap, existing) =>
  cap.status === 'built' && Boolean(cap.module) && !cap.alternatives.some((a) => existing.includes(a.tool));

function chooseTool(cap, existing) {
  const kept = cap.alternatives.find((a) => existing.includes(a.tool));
  return kept
    ? { tool: kept.tool, reason: `kept: client already runs it — ${kept.when} (DEL-002)` }
    : { tool: cap.defaultTool, reason: 'Keystone default' };
}

const SUITES_BY_RISK = { high: '@smoke @regression @e2e', medium: '@smoke @regression', low: '@regression' };

function writeOnce(file, content, created) {
  if (existsSync(file)) return false;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  created.push(file);
  return true;
}

/** CI system → adapter (directory and config name) and pipeline template. */
const CI = {
  'github-actions': { dir: 'ci/github-actions', name: 'github-actions' },
  'azure-devops': { dir: 'ci/azure-devops', name: 'azure-devops', template: 'azure-pipelines.yml' },
  gitlab: { dir: 'ci/gitlab', name: 'gitlab-ci', template: '.gitlab-ci.yml' },
  jenkins: { dir: 'ci/jenkins', name: 'jenkins', template: 'Jenkinsfile' },
};

function clientConfig(p, facts) {
  const web = p.systems.find((s) => s.kind === 'web');
  const api = p.systems.find((s) => s.kind === 'api');
  const envs = p.environments
    .map((env) => {
      const parts = [];
      if (web?.urls[env]) parts.push(`web: { baseUrl: '${web.urls[env]}' }`);
      if (api?.urls[env]) parts.push(`api: { baseUrl: '${api.urls[env]}' }`);
      return `    ${env.includes('-') ? `'${env}'` : env}: {${parts.length ? ` ${parts.join(', ')} ` : ''}},`;
    })
    .join('\n');
  const perf = facts.has('performance-critical');
  const modules = [];
  if (web) modules.push(`web: { pageReadyBudgetMs: ${perf ? 2_500 : 4_000} }`);
  if (web && p.wants.includes('mobile-web'))
    modules.push(`mobile: { devices: ['Pixel 7', 'iPhone 15'], tags: ['@smoke'] }`);
  if (api) modules.push(`api: { requestBudgetMs: ${perf ? 800 : 1_500}, maxCapturedExchanges: 5 }`);
  const fallback = web ? `    web: { baseUrl: 'https://example.invalid/' },\n` : '';
  const apiFallback = api ? `    api: { baseUrl: 'https://example.invalid/' },\n` : '';
  // Lenses over journeys (#74): wanted and built, report-only until the baseline is clean (then enforce).
  const LENS_FOR = { render: 'render', accessibility: 'a11y', responsive: 'responsive', visual: 'visual' };
  const lenses = web
    ? Object.entries(LENS_FOR)
        .filter(
          ([want]) => p.wants.includes(want) && caps.some((c) => c.key === want && c.status === 'built'),
        )
        .map(([, lens]) => `${lens}: {}`)
    : [];
  const lensLine = lenses.length
    ? `    // Lenses report first; set enforce: true per lens once its baseline is clean.\n    lenses: { ${lenses.join(', ')} },\n`
    : '';
  const mainTags = p.cadence === 'continuous' ? `['@smoke']` : `['@smoke', '@e2e']`;
  return `import { defineClientConfig } from '@framework';

// Generated once by the framework generator from profile.json; edit freely afterwards.
export default defineClientConfig({
  name: '${p.client}',
  defaults: {
${fallback}${apiFallback}    modules: { ${modules.join(', ')} },
    adapters: { 'json-results': {}${CI[p.constraints.ci] ? `, '${CI[p.constraints.ci].name}': {}` : ''} },
    runPolicy: { main: { tags: ${mainTags}, target: 'cloud' } },
${lensLine}  },
  environments: {
${envs}
  },
});
`;
}

function scaffolds(p, created) {
  const clientDir = path.join(outRoot, p.client);
  for (const d of p.domains) {
    const base = path.join(clientDir, 'domains', d.name);
    const kinds = new Set(d.systems.map((n) => p.systems.find((s) => s.name === n)?.kind));
    const tags = SUITES_BY_RISK[d.risk].split(' ');
    const Name = d.name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
    for (const dir of ['ui', 'flows', 'api', 'data'])
      writeOnce(path.join(base, dir, '.gitkeep'), '', created);
    if (kinds.has('web')) {
      for (const j of d.journeys.length ? d.journeys : [`${d.name} smoke`]) {
        const slug = j
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        writeOnce(
          path.join(base, 'tests/web', `${slug}.scaffold.ts`),
          `// Scaffold (not run): rename to ${slug}.spec.ts once flows exist and the assertion is real (TQA-001).
import { expect, test } from '@framework';
// import { ${Name}Flow } from '../../flows/${d.name}.flow';

test('${j}', { tag: [${tags.map((t) => `'${t}'`).join(', ')}, '@domain:${d.name}'] }, async ({ openPage }) => {
  // const flow = await ${Name}Flow.open(openPage);
  // await flow.<business action>();
  // await expect(flow.<observable state>).<outcome>;
  expect(openPage).toBeDefined();
});
`,
          created,
        );
      }
    }
    const secCap = caps.find((c) => c.key === 'security');
    const firstWeb = p.domains.find((x) =>
      x.systems.some((n) => p.systems.find((s) => s.name === n)?.kind === 'web'),
    );
    if (d === firstWeb && p.wants.includes('security') && usesKeystone(secCap, p.constraints.existingTools)) {
      // One passive ZAP baseline per web front end (#45); deeper security tests are written per domain.
      writeOnce(
        path.join(base, 'tests/security', 'baseline.scaffold.ts'),
        `// Scaffold (not run): rename to baseline.spec.ts; agree failOn and any accepted risks (with expiry) first.
import { expect, test } from '@framework';

test('${d.name} has no high-risk findings in the ZAP baseline', { tag: ['@regression', '@domain:${d.name}'] }, async ({ security }) => {
  const alerts = await security.baseline();
  expect(alerts.filter((a) => a.risk === 'high')).toEqual([]);
});
`,
        created,
      );
    }
    const perfCap = caps.find((c) => c.key === 'performance');
    if (
      kinds.has('api') &&
      p.wants.includes('performance') &&
      usesKeystone(perfCap, p.constraints.existingTools)
    ) {
      // Load starter (ADR 0012): a k6 script per API domain and a case that runs it with budgets.
      writeOnce(
        path.join(clientDir, 'perf', `${d.name}-browse.js`),
        `// k6 starter (not tuned): replace the request with the domain's busiest read path.
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { thresholds: { checks: ['rate>0.99'] } };

export default function () {
  const res = http.get(\`\${__ENV.BASE_URL}/<resource>\`);
  check(res, { 'status 200': (r) => r.status === 200 });
  sleep(0.5);
}
`,
        created,
      );
      writeOnce(
        path.join(base, 'tests/perf', `${d.name}-load.scaffold.ts`),
        `// Scaffold (not run): rename to ${d.name}-load.spec.ts once perf/${d.name}-browse.js calls a real path.
import { expect, test } from '@framework';

test('${d.name} stays fast under smoke load', { tag: ['@regression', '@domain:${d.name}'] }, async ({ perf }) => {
  const result = await perf.run('${d.name}-browse', { budgets: { p95: 800, errorRate: 0.01 } });
  expect(result.requests).toBeGreaterThan(0);
});
`,
        created,
      );
    }
    if (kinds.has('api')) {
      writeOnce(
        path.join(base, 'tests/api', `${d.name}.scaffold.ts`),
        `// Scaffold (not run): rename to ${d.name}.spec.ts with a real contract and outcome (TQA-001).
import { expect, test } from '@framework';
// import { ${Name}Schema } from '../../api/${d.name}.schema';

test('${d.name} resource honours its contract', { tag: [${tags.map((t) => `'${t}'`).join(', ')}, '@domain:${d.name}', '@layer:L3'] }, async ({ api }) => {
  // const res = await api.get('/<resource>', { schema: ${Name}Schema, expectStatus: 200 });
  // expect(res.body.<field>).<outcome>;
  expect(api).toBeDefined();
});
`,
        created,
      );
    }
  }
}

function strategy(p, facts, rules, caps) {
  const wanted = caps.filter((c) => p.wants.includes(c.key));
  const unknown = p.wants.filter((w) => !caps.some((c) => c.key === w));
  const applicable = rules.filter((r) => applies(r, facts));
  const byArea = applicable.reduce((acc, r) => ((acc[r.area] ??= []).push(r), acc), {});
  const lines = [
    `# Test strategy — ${p.client}`,
    '',
    `Generated by Keystone's framework generator from \`profile.json\`; regenerate with \`npm run ks -- init --profile clients/${p.client}/profile.json\`. Do not edit by hand.`,
    '',
    `**Context:** ${p.summary}`,
    '',
    `**Profile facts:** ${[...facts].sort().join(', ')} · **Environments:** ${p.environments.join(', ')} · **Release cadence:** ${p.cadence} · **CI:** ${p.constraints.ci} · **AI:** ${p.constraints.aiEnabled ? 'enabled as a supervised adapter (AIG rules apply)' : 'not used (ADR 0011)'}`,
    '',
    '## Test matrix',
    '',
    `| Domain (risk) | ${wanted.map((c) => c.name).join(' | ')} |`,
    `| --- | ${wanted.map(() => '---').join(' | ')} |`,
  ];
  for (const d of [...p.domains].sort(
    (a, b) => ['high', 'medium', 'low'].indexOf(a.risk) - ['high', 'medium', 'low'].indexOf(b.risk),
  )) {
    const kinds = new Set(d.systems.map((n) => p.systems.find((s) => s.name === n)?.kind));
    const cells = wanted.map((c) => {
      const needs = c.needsFacts ?? [];
      const relevant =
        (needs.includes('ui') && kinds.has('web')) ||
        (needs.includes('api') && kinds.has('api')) ||
        (needs.includes('mobile') && kinds.has('mobile')) ||
        (needs.includes('events') && kinds.has('events')) ||
        (needs.includes('openapi') && kinds.has('api') && facts.has('openapi')) ||
        (!needs.some((n) => ['ui', 'api', 'mobile', 'events', 'openapi'].includes(n)) &&
          (d.risk !== 'low' || c.key === 'security'));
      if (!relevant) return '—';
      const functional = c.testTypes.every((t) =>
        ['smoke', 'sanity', 'feature', 'regression', 'e2e'].includes(t),
      );
      return functional ? SUITES_BY_RISK[d.risk].replace(/@/g, '') : c.testTypes.join(', ');
    });
    lines.push(`| ${d.name} (${d.risk}) | ${cells.join(' | ')} |`);
  }
  lines.push(
    '',
    '## Capabilities and tools',
    '',
    '| Capability | Level | Tool | Why | Keystone status |',
    '| --- | --- | --- | --- | --- |',
  );
  for (const c of wanted) {
    const { tool, reason } = chooseTool(c, p.constraints.existingTools);
    lines.push(
      `| ${c.name} | ${c.level} | ${tool} | ${reason} | ${
        c.status !== 'built'
          ? `planned (${c.card})`
          : usesKeystone(c, p.constraints.existingTools)
            ? 'built'
            : "client's tool; results via npm run import:results"
      } |`,
    );
  }
  const gaps = wanted.filter((c) => c.status !== 'built');
  lines.push('', '## Gaps between wants and what is built', '');
  lines.push(
    gaps.length
      ? gaps
          .map(
            (c) =>
              `- **${c.name}** — planned in Keystone ${c.card}; until then covered by review or by the client's existing tools.`,
          )
          .join('\n')
      : '- None: every wanted capability is built.',
  );
  if (unknown.length)
    lines.push(`- Not in the capability catalogue: ${unknown.join(', ')} — raise a Keystone card.`);
  lines.push(
    '',
    '## Run policy',
    '',
    '| Trigger | Runs | Target |',
    '| --- | --- | --- |',
    '| pre-push | cases affected by the change | local |',
    '| pr | affected @smoke and @sanity | cloud (cheap) |',
    '| pre-stage | everything | container (local) |',
    '| stage | everything | cloud (QA gate) |',
    `| main | ${p.cadence === 'continuous' ? '@smoke' : '@smoke, @e2e'} | cloud |`,
    '| nightly | everything | cloud |',
    '',
    `## Applicable rules (${applicable.length} of ${rules.length})`,
    '',
    'From the Keystone QA/QE rule base; `must` rules are binding for this engagement.',
  );
  for (const [area, list] of Object.entries(byArea)) {
    lines.push('', `### ${area}`, '');
    for (const r of list) lines.push(`- **${r.id}** (${r.level}) ${r.title} — ${r.statement}`);
  }
  return `${lines.join('\n')}\n`;
}

// ---- CLI ----
const argv = process.argv.slice(2);
const opt = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? undefined : argv[i + 1];
};
const profilePath = opt('profile');
if (!profilePath) fail('Usage: npm run ks -- init --profile <profile.json> [--out clients] [--force]');
const outRoot = path.resolve(root, opt('out') ?? 'clients');
const force = argv.includes('--force');

const parsed = profileSchema.safeParse(JSON.parse(readFileSync(path.resolve(profilePath), 'utf8')));
if (!parsed.success) fail(`Invalid profile ${profilePath}:\n${z.prettifyError(parsed.error)}`);
const p = parsed.data;
for (const d of p.domains) {
  for (const s of d.systems)
    if (!p.systems.some((x) => x.name === s)) fail(`Domain ${d.name} references unknown system ${s}`);
}

const facts = deriveFacts(p);
const rules = loadRules();
const caps = JSON.parse(readFileSync(path.join(root, 'catalogue/capabilities.json'), 'utf8')).capabilities;
const clientDir = path.join(outRoot, p.client);
const created = [];

mkdirSync(clientDir, { recursive: true });
writeFileSync(path.join(clientDir, 'profile.json'), `${JSON.stringify(p, null, 2)}\n`);
const modules = [
  ...new Set([
    // Support module every framework needs: factories and cleanup (DAT-001, DAT-002).
    'data',
    ...caps
      .filter((c) => p.wants.includes(c.key) && usesKeystone(c, p.constraints.existingTools))
      .map((c) => c.module),
  ]),
].sort();
const adapters = ['reporters/json', ...(CI[p.constraints.ci] ? [CI[p.constraints.ci].dir] : [])];
// The client's pipeline (shared gates only), placed at the client repo root by the export.
if (CI[p.constraints.ci]?.template) {
  const t = CI[p.constraints.ci].template;
  writeOnce(
    path.join(clientDir, 'ci', t),
    readFileSync(path.join(root, 'templates/ci', t), 'utf8').replaceAll('{{CLIENT}}', p.client),
    created,
  );
}
const ksFile = path.join(clientDir, 'keystone.json');
if (force || !existsSync(ksFile))
  writeFileSync(ksFile, `${JSON.stringify({ modules, adapters }, null, 2)}\n`);
writeOnce(path.join(clientDir, 'client.config.ts'), clientConfig(p, facts), created);
writeOnce(
  path.join(clientDir, 'shared/fixtures/index.ts'),
  `import { test as base } from '@framework';\n\n/** Client-wide fixtures (roles, sessions, shared data). */\nexport const test = base.extend({});\nexport { expect } from '@framework';\n`,
  created,
);
scaffolds(p, created);
writeFileSync(path.join(clientDir, 'TEST-STRATEGY.md'), strategy(p, facts, rules, caps));

console.log(
  `${p.client}: ${created.length} files created, strategy and keystone.json written (${modules.join(', ') || 'no built modules'})`,
);
console.log(
  `applicable rules: ${rules.filter((r) => applies(r, facts)).length} of ${rules.length}; facts: ${[...facts].sort().join(', ')}`,
);
