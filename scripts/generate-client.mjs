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

/** Test packs (#360, ADR 0015): reusable units of test design, selected from needs and wants. */
function loadPacks() {
  const dir = path.join(root, 'packs');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')))
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** Packs whose capability is wanted, covered by Keystone (not a kept client tool) and whose facts hold. */
function selectPacks(p, facts) {
  return loadPacks().filter((pack) => {
    const cap = caps.find((c) => c.key === pack.capability);
    return (
      cap &&
      p.wants.includes(cap.key) &&
      usesKeystone(cap, p.constraints.existingTools) &&
      pack.needsFacts.every((f) => facts.has(f))
    );
  });
}

const fill = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? `{{${k}}}`);

/** Writes every selected pack's scaffolds, once each; returns the scaffold count per pack. */
function scaffolds(p, facts, created) {
  const clientDir = path.join(outRoot, p.client);
  const kindsOf = (d) => new Set(d.systems.map((n) => p.systems.find((s) => s.name === n)?.kind));
  for (const d of p.domains)
    for (const dir of ['ui', 'flows', 'api', 'data'])
      writeOnce(path.join(clientDir, 'domains', d.name, dir, '.gitkeep'), '', created);
  const counts = {};
  for (const pack of selectPacks(p, facts)) {
    counts[pack.key] = 0;
    for (const sc of pack.scaffolds) {
      const template = readFileSync(path.join(root, 'packs/templates', pack.key, sc.template), 'utf8');
      const domains = p.domains.filter((d) => kindsOf(d).has(sc.kind));
      const targets = sc.each === 'first-domain' ? domains.slice(0, 1) : domains;
      for (const d of targets) {
        const system = d.systems.find((n) => p.systems.find((s) => s.name === n)?.kind === sc.kind) ?? '';
        const base = {
          domain: d.name,
          Domain: d.name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase()),
          system,
          tags: SUITES_BY_RISK[d.risk]
            .split(' ')
            .map((t) => `'${t}'`)
            .join(', '),
        };
        const items =
          sc.each === 'journey'
            ? (d.journeys.length ? d.journeys : [`${d.name} smoke`]).map((j) => ({
                ...base,
                journey: j,
                slug: j
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/^-|-$/g, ''),
              }))
            : [base];
        for (const vars of items)
          if (writeOnce(path.join(clientDir, fill(sc.path, vars)), fill(template, vars), created))
            counts[pack.key]++;
      }
    }
  }
  return counts;
}

function strategy(p, facts, rules, caps, packCounts = {}) {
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
  const packs = loadPacks().filter((k) => k.key in packCounts);
  lines.push(
    '',
    '## Test packs',
    '',
    'Generated from the needs and wants above; testers complete the scaffolds (`.scaffold.ts` → `.spec.ts`).',
    '',
    '| Pack | Levels | Types | Scaffolds | Rules |',
    '| --- | --- | --- | --- | --- |',
    ...packs.map(
      (k) =>
        `| ${k.name} | ${k.levels.join(', ')} | ${k.types.join(', ')} | ${k.scaffolds.length ? packCounts[k.key] : 'configuration'} | ${k.rules.join(', ') || '—'} |`,
    ),
  );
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
const packCounts = scaffolds(p, facts, created);
writeFileSync(path.join(clientDir, 'TEST-STRATEGY.md'), strategy(p, facts, rules, caps, packCounts));

console.log(
  `${p.client}: ${created.length} files created, strategy and keystone.json written (${modules.join(', ') || 'no built modules'})`,
);
console.log(
  `applicable rules: ${rules.filter((r) => applies(r, facts)).length} of ${rules.length}; facts: ${[...facts].sort().join(', ')}`,
);
