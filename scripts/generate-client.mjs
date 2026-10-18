/**
 * Profile-driven framework generator (#295): a client's needs and wants in, their framework out.
 * Deterministic (ADR 0011): the same profile always produces the same files; no AI is involved.
 *
 *   npm run ks -- init --profile <profile.json> [--out clients] [--force] [--strict]
 *
 * Reads the QA/QE rule base (rules/*.json) and the capability catalogue (catalogue/capabilities.json),
 * then writes clients/<name>/:
 *   profile.json         the input, kept for regeneration
 *   keystone.json        selected modules and adapters
 *   client.config.ts     environments, module budgets, run policy
 *   domains/<domain>/    ui, flows, api, data, tests/web, tests/api, with .scaffold.ts starters
 *   TEST-STRATEGY.md     applicable rule metadata, test matrix, chosen tools with reasons, gaps
 *   QAOPS.md             the QAOps loop, RACI, pipeline health and the first charter (#532)
 * Hand-written files are never overwritten; TEST-STRATEGY.md and keystone.json are regenerated
 * (keystone.json only with --force once edited by hand). Scaffolds are not tests until renamed to
 * .spec.ts, so nothing hollow ever runs (TQA-001).
 * Planning data (profile.plan, #381) is checked against the applicable rules; gaps are listed in the
 * strategy, and --strict exits 1 when a must rule's data is missing.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { z } from 'zod';
import { nodeBin, npmCli } from './lib/bin.mjs';
import { planGaps, planSchema } from './lib/plan.mjs';
import { profileSchema, SECRET_KEYS } from './lib/profile.mjs';
import { loadSystems, sutCompose, toYaml, unrun } from './lib/systems.mjs';
import { checkStories } from './lib/stories.mjs';

const root = path.resolve(import.meta.dirname, '..');
/**
 * Secrets providers (#32) → the adapter's example reference and the GitHub Actions lines that
 * authenticate the way each vendor recommends (OIDC or a scoped machine identity, never a person's
 * account). Generated commented out: the team enables them with the adapter (SECRETS.md).
 */
const OIDC = ['id-token: write # OIDC: the pipeline proves its identity, no stored cloud keys'];
const SECRET_PROVIDERS = {
  env: { title: 'CI secrets and a local .env' },
  onepassword: {
    title: '1Password',
    example: 'op://<vault>/<item>/password',
    env: ['OP_SERVICE_ACCOUNT_TOKEN: ${{ secrets.OP_SERVICE_ACCOUNT_TOKEN }}'],
    steps: ['- uses: 1password/install-cli-action@v4'],
  },
  bitwarden: {
    title: 'Bitwarden Secrets Manager',
    example: '<secret id>',
    steps: [
      '# In CI the official action loads the same secrets into the job environment (masked).',
      '- uses: bitwarden/sm-action@v3',
      '  with:',
      '    access_token: ${{ secrets.BWS_ACCESS_TOKEN }}',
      '    secrets: |',
      '      <secret id> > AUTH_ADMIN_PASSWORD',
    ],
  },
  infisical: {
    title: 'Infisical',
    example: '/<folder>/<SECRET_NAME>',
    env: ['INFISICAL_TOKEN: ${{ secrets.INFISICAL_TOKEN }}'],
    steps: ['- run: npm install -g @infisical/cli'],
  },
  'hashicorp-vault': {
    title: 'OpenBao or HashiCorp Vault',
    example: '<path>#password',
    permissions: OIDC,
    env: ['VAULT_ADDR: ${{ vars.VAULT_ADDR }}'],
    steps: [
      '- uses: hashicorp/vault-action@v4',
      '  with:',
      '    url: ${{ vars.VAULT_ADDR }}',
      '    method: jwt',
      '    role: keystone-ci',
      '    exportToken: true',
    ],
  },
  'aws-secrets-manager': {
    title: 'AWS Secrets Manager',
    example: '<secret name>#password',
    permissions: OIDC,
    steps: [
      '- uses: aws-actions/configure-aws-credentials@v6',
      '  with:',
      '    role-to-assume: ${{ vars.AWS_ROLE_ARN }}',
      '    aws-region: ${{ vars.AWS_REGION }}',
    ],
  },
  'azure-key-vault': {
    title: 'Azure Key Vault',
    example: '<secret name>',
    permissions: OIDC,
    steps: [
      '- uses: azure/login@v3',
      '  with:',
      '    client-id: ${{ vars.AZURE_CLIENT_ID }}',
      '    tenant-id: ${{ vars.AZURE_TENANT_ID }}',
      '    subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}',
    ],
  },
  'gcp-secret-manager': {
    title: 'Google Cloud Secret Manager',
    example: '<secret name>',
    permissions: OIDC,
    steps: [
      '- uses: google-github-actions/auth@v3',
      '  with:',
      '    workload_identity_provider: ${{ vars.GCP_WORKLOAD_IDENTITY_PROVIDER }}',
      '    service_account: ${{ vars.GCP_SERVICE_ACCOUNT }}',
      '- uses: google-github-actions/setup-gcloud@v3',
    ],
  },
  'macos-keychain': {
    title: 'macOS Keychain (laptops) and CI secrets (pipelines)',
    example: '<service>/<account>',
    env: ['AUTH_ADMIN_PASSWORD: ${{ secrets.AUTH_ADMIN_PASSWORD }}'],
  },
};
const SECRETS = SECRET_PROVIDERS;
if (Object.keys(SECRETS).join() !== SECRET_KEYS.join())
  throw new Error('secrets providers and the profile schema disagree: update scripts/lib/profile.mjs');

/** The provider's commented lines for one block of the GitHub Actions template, or nothing. */
const ciLines = (lines, indent, intro) =>
  lines?.length
    ? `${intro ? `${indent}# ${intro}\n` : ''}${lines.map((l) => `${indent}# ${l}`).join('\n')}\n`
    : '';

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
/** Keystone's module serves the capability unless the client's chosen or kept tool is a peer (ADR 0019). */
const usesKeystone = (cap, existing, chosen = {}) =>
  cap.status === 'built' &&
  Boolean(cap.module) &&
  (chosen[cap.key]
    ? !cap.alternatives.some((a) => a.tool === chosen[cap.key])
    : !cap.alternatives.some((a) => existing.includes(a.tool)));

function chooseTool(cap, existing, chosen = {}) {
  const picked = cap.alternatives.find((a) => a.tool === chosen[cap.key]);
  if (picked) return { tool: picked.tool, reason: `chosen in guided setup — ${picked.when} (ADR 0019)` };
  if (chosen[cap.key]) return { tool: cap.defaultTool, reason: 'chosen in guided setup: Keystone default' };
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
  'github-actions': {
    dir: 'ci/github-actions',
    name: 'github-actions',
    template: 'github-actions.yml',
    // GitHub reads workflows only from here, so a client repo gets it in place (#168).
    repoPath: '.github/workflows/keystone.yml',
  },
  // Open-source forges run GitHub-compatible workflows from their own folder (ADR 0017).
  gitea: {
    dir: 'ci/gitea-actions',
    name: 'gitea-actions',
    template: 'github-actions.yml',
    repoPath: '.gitea/workflows/keystone.yml',
  },
  forgejo: {
    dir: 'ci/gitea-actions',
    name: 'gitea-actions',
    template: 'github-actions.yml',
    repoPath: '.forgejo/workflows/keystone.yml',
  },
  'azure-devops': { dir: 'ci/azure-devops', name: 'azure-devops', template: 'azure-pipelines.yml' },
  gitlab: { dir: 'ci/gitlab', name: 'gitlab-ci', template: '.gitlab-ci.yml' },
  jenkins: { dir: 'ci/jenkins', name: 'jenkins', template: 'Jenkinsfile' },
};

/** Notifiers: the secret each reads (ADR 0017: open source first). */
const NOTIFIERS = {
  mattermost: { title: 'Mattermost', secret: 'MATTERMOST_WEBHOOK_URL' },
  ntfy: { title: 'ntfy', secret: 'NTFY_TOPIC' },
  webhook: { title: 'a webhook', secret: 'WEBHOOK_URL (and WEBHOOK_SECRET to sign)' },
  slack: { title: 'Slack', secret: 'SLACK_WEBHOOK_URL' },
  teams: { title: 'Microsoft Teams', secret: 'TEAMS_WEBHOOK_URL' },
};

/** Test management tools (#117): the options each needs; results mirror there after every run. */
const TEST_MANAGEMENT = {
  // Open source and free first (ADR 0017); commercial tools beside them.
  'kiwi-tcms': {
    title: 'Kiwi TCMS',
    options: `{ url: 'https://<kiwi host>', planId: 0, buildId: 0 }`,
    secrets: 'KIWI_USERNAME, KIWI_PASSWORD',
  },
  testlink: {
    title: 'TestLink',
    options: `{ url: 'https://<testlink host>', testPlanId: 0, buildName: '<build>' }`,
    secrets: 'TESTLINK_DEV_KEY',
  },
  qase: {
    title: 'Qase',
    options: `{ projectCode: '<PROJECT>' }`,
    secrets: 'QASE_API_TOKEN',
  },
  xray: {
    title: 'Jira Xray',
    options: `{ projectKey: '<JIRA project>' }`,
    secrets: 'XRAY_CLIENT_ID, XRAY_CLIENT_SECRET',
  },
  testrail: {
    title: 'TestRail',
    options: `{ url: 'https://<org>.testrail.io', projectId: 0 }`,
    secrets: 'TESTRAIL_USERNAME, TESTRAIL_API_KEY',
  },
  'azure-test-plans': {
    title: 'Azure Test Plans',
    options: `{ organizationUrl: 'https://dev.azure.com/<org>', project: '<project>', planId: 0, suiteId: 0 }`,
    secrets: 'AZURE_DEVOPS_PAT',
  },
};

/** Who does what in each operating model (QAOps, #532): R responsible, A accountable, C consulted, I informed. */
const RACI = {
  embedded: { dev: 'R', qa: 'A', ops: 'C', product: 'C' },
  'system-team': { dev: 'C', qa: 'R', ops: 'C', product: 'A' },
  tcoe: { dev: 'C', qa: 'R', ops: 'I', product: 'A' },
  'managed-service': { dev: 'C', qa: 'R', ops: 'C', product: 'A' },
};

/**
 * QAOPS.md (#532, EVC-7): the QAOps loop as this client runs it — trigger, execute, report, learn —
 * with its commands, who does what, the pipeline health it watches and its first exploratory
 * charter. Regenerated from the profile, like the strategy.
 */
function qaops(p) {
  const model = p.plan?.operatingModel ?? 'embedded';
  const roles = p.plan?.roles;
  const raci = RACI[model];
  const owner = roles?.strategy ?? 'QA lead';
  const high = p.domains.filter((d) => d.risk === 'high').map((d) => d.name);
  const row = (activity, r) => `| ${activity} | ${r.dev} | ${r.qa} | ${r.ops} | ${r.product} |`;
  const kpis = p.plan?.kpis?.length
    ? p.plan.kpis.map((k) => `- ${k.id}: ${k.target} (${k.owner})`)
    : ['- pass-rate, flaky-rate, feedback-time, escaped-defects (set targets in profile.json plan.kpis)'];
  return [
    `# QAOps at ${p.client}`,
    '',
    `Quality run as an operation: every change is tested in the pipeline behind gates, results reach QA, Dev and Ops together, and production signals feed the next cycle. Operating model: **${model}**${roles ? `; strategy owner ${roles.strategy}, triage ${roles.triage}, acceptance ${roles.acceptance.join(', ')}` : ''}.`,
    '',
    '## The loop',
    '',
    '| Stage | Here | Command |',
    '| --- | --- | --- |',
    `| Trigger | Pull requests, merges, deployments and the nightly schedule select suites by run policy (${p.constraints.ci}) | \`RUN_TRIGGER=pr npm test\` |`,
    '| Execute | Each tool the profile chose runs its suites; results join one model | `npm test`; ported suites `npm run suites` |',
    '| Report | Summary with failures, causes and pipeline health; release gate; defects in the tracker | `reports/summary.md`, `npx keystone gate`, `npx keystone defects` |',
    '| Learn | Evidence center: baseline vs now, KPI trends and forecasts; manual sessions and traceability | `npx keystone evidence`, `npx keystone manual plan`, `npx keystone trace` |',
    '',
    '## Who does what (RACI)',
    '',
    '| Activity | Developers | QA | Operations | Product |',
    '| --- | --- | --- | --- | --- |',
    row('Cases for new features', { ...raci, dev: 'R', qa: 'A' }),
    row('Pipeline and gates', raci),
    row('Failure triage and defects', { dev: 'R', qa: 'A', ops: 'C', product: 'I' }),
    row('Release decision', { dev: 'I', qa: 'R', ops: 'C', product: 'A' }),
    row('Production signals back into tests', { dev: 'C', qa: 'R', ops: 'A', product: 'I' }),
    '',
    '## Pipeline health',
    '',
    'Every run appends to `reports/history.jsonl`; `reports/summary.md` ends with the health of the last ten runs (runs passed, flaky cases per run, median duration). A falling pass rate or rising flakiness is triaged before new work.',
    '',
    '## KPIs reviewed together',
    '',
    ...kpis,
    '',
    '## First exploratory charter',
    '',
    `Owner ${owner}, 60 minutes: explore ${high.length ? high.join(', ') : p.domains[0].name} with the stories of the current sprint as the map; record it with \`npx keystone manual session --story <key> --charter 1 --result pass|issues|blocked --criteria <AC ids>\` so it counts as evidence. \`npx keystone manual plan\` lists the charters for every story in the sprint.`,
    '',
  ].join('\n');
}

/** Trackers (#488): the adapter, its options and secrets; tickets are read and defects filed there. */
const TRACKERS = {
  'github-issues': {
    dir: 'github-issues',
    title: 'GitHub Issues',
    options: `{ repo: '<owner/name>' }`,
    secrets: 'GITHUB_TOKEN',
  },
  'gitlab-issues': {
    dir: 'gitlab',
    title: 'GitLab issues',
    options: `{ project: '<group/project>' }`,
    secrets: 'GITLAB_TOKEN',
  },
  'gitea-issues': {
    dir: 'gitea',
    title: 'Gitea issues',
    options: `{ url: 'https://<gitea host>', repo: '<owner/name>' }`,
    secrets: 'GITEA_TOKEN',
  },
  jira: {
    dir: 'jira',
    title: 'Jira',
    options: `{ url: 'https://<org>.atlassian.net', project: '<KEY>' }`,
    secrets: 'JIRA_EMAIL, JIRA_API_TOKEN',
  },
  'azure-boards': {
    dir: 'azure-boards',
    title: 'Azure Boards',
    options: `{ org: '<org>', project: '<project>' }`,
    secrets: 'AZURE_DEVOPS_PAT',
  },
  linear: { dir: 'linear', title: 'Linear', options: `{ team: '<TEAM>' }`, secrets: 'LINEAR_API_KEY' },
  redmine: {
    dir: 'redmine',
    title: 'Redmine',
    options: `{ url: 'https://<redmine host>', project: '<identifier>' }`,
    secrets: 'REDMINE_API_KEY',
  },
};

/** Adapters in client config; chosen integrations stay off until the team fills in their settings. */
function adapterConfig(p) {
  const entries = [
    `'json-results': {}`,
    ...(CI[p.constraints.ci] ? [`'${CI[p.constraints.ci].name}': {}`] : []),
  ];
  const provider = SECRETS[p.constraints.secrets];
  const tm = TEST_MANAGEMENT[p.constraints.testManagement];
  const notifier = NOTIFIERS[p.constraints.notifications];
  const tracker = TRACKERS[p.constraints.tracker];
  if (!provider.example && !tm && !notifier && !tracker) return `{ ${entries.join(', ')} }`;
  if (localTracker(p))
    // The forge the local systems run is the tracker (#670): stories seeded by npm run sut:seed; the
    // token from the macOS Keychain on a Mac, from the environment in CI.
    entries.push(
      `// Stories and defects in the local forge (compose/seed.mjs seeds it after sut:up).\n      'gitea-issues': { options: { url: 'http://localhost:3300', repo: '${p.client}/qa' } }`,
      `'macos-keychain': {\n        enabled: process.platform === 'darwin' && !process.env.CI,\n        options: { map: { GITEA_TOKEN: '${p.client}-forge-tracker' } },\n      }`,
    );
  else if (tracker)
    entries.push(
      `// Tickets read and defects filed in ${tracker.title}; secrets ${tracker.secrets}, then enable.\n      '${p.constraints.tracker}': { enabled: false, options: ${tracker.options} }`,
    );
  if (notifier)
    entries.push(
      `// Failed runs to ${notifier.title}; set the secret ${notifier.secret}, then enable.\n      '${p.constraints.notifications}': { enabled: false }`,
    );
  if (tm)
    entries.push(
      `// Results to ${tm.title} against the case keys in @tc tags (or options.ids); secrets ${tm.secrets}.\n      '${p.constraints.testManagement}': { enabled: false, options: ${tm.options} }`,
    );
  if (provider.example)
    entries.push(
      `// Secrets from ${provider.title} (SECRETS.md): map each key, then enable.\n      '${p.constraints.secrets}': {\n        enabled: false,\n        options: { map: { AUTH_ADMIN_PASSWORD: '${provider.example}' } },\n      }`,
    );
  return `{\n      ${entries.join(',\n      ')},\n    }`;
}

/** How each device cloud names an uploaded app, and its WebKit-on-macOS entry (#27, #116). */
const DEVICE_CLOUDS = {
  browserstack: { app: 'bs://<app id>', mac: { os: 'OS X', osVersion: 'Sonoma' }, playwright: true },
  saucelabs: { app: 'storage:filename=<app file>', playwright: false },
  lambdatest: { app: 'lt://<app id>', mac: { os: 'macOS', osVersion: 'Sonoma' }, playwright: true },
};

/** Native apps run through Appium when the client has a mobile system and wants native coverage. */
const wantsNative = (p) => p.wants.includes('mobile') && p.systems.some((s) => s.kind === 'mobile');

/** The tracker is the forge this client's local systems run (#670). */
const localTracker = (p) =>
  p.constraints.tracker === 'gitea-issues' && p.systems.some((s) => s.runs === 'gitea');

/** The mobile module's options: emulation, cloud browsers and native apps, as the profile asks. */
function mobileConfig(p, web) {
  const cloud = DEVICE_CLOUDS[p.constraints.deviceCloud];
  const parts = [];
  if (web && p.wants.includes('mobile-web'))
    parts.push(`devices: ['Pixel 7', 'iPhone 15'], tags: ['@smoke']`);
  if (web && cloud?.playwright && p.wants.includes('compatibility'))
    parts.push(
      `cloud: { adapter: '${p.constraints.deviceCloud}', browsers: [{ browser: 'chrome' }, { browser: 'edge' }, { browser: 'webkit', os: '${cloud.mac.os}', osVersion: '${cloud.mac.osVersion}' }] }`,
    );
  if (wantsNative(p))
    parts.push(
      cloud
        ? `native: [{ platform: 'android', device: 'Google Pixel 8', app: '${cloud.app}', cloud: '${p.constraints.deviceCloud}' }]`
        : `native: [{ platform: 'android', device: 'Android Emulator', app: 'apps/<app>.apk' }]`,
    );
  return parts.join(', ');
}

/**
 * A portfolio's further products (#472): the first web and api systems are the defaults; every
 * other web or api system tests the domains that list it. A domain on two web (or two api)
 * systems is ambiguous: its tests could not know which address they run against.
 */
function furtherSystems(p) {
  const defaults = new Set(
    ['web', 'api'].map((k) => p.systems.find((s) => s.kind === k)?.name).filter(Boolean),
  );
  const others = p.systems.filter((s) => ['web', 'api'].includes(s.kind) && !defaults.has(s.name));
  for (const d of p.domains)
    for (const kind of ['web', 'api']) {
      const own = d.systems.filter((n) => p.systems.find((s) => s.name === n)?.kind === kind);
      if (own.length > 1)
        fail(
          `Domain ${d.name} uses two ${kind} systems (${own.join(', ')}); split it so each domain has one (#472).`,
        );
    }
  return others
    .map((s) => ({ ...s, domains: p.domains.filter((d) => d.systems.includes(s.name)).map((d) => d.name) }))
    .filter((s) => s.domains.length);
}

/** The projects shared CI runs: browser and API, for the default system and each further one (#429, #472). */
function ciProjects(p) {
  const kinds = (k) => p.systems.some((s) => s.kind === k);
  const names = [
    ...(kinds('web') ? ['web-chromium'] : []),
    ...(kinds('api') ? ['api'] : []),
    ...furtherSystems(p).map((s) => (s.kind === 'web' ? `web-chromium-${s.name}` : `api-${s.name}`)),
  ];
  // Each project's @isolated cases run in its "-isolated" companion, after the parallel ones (#486).
  return [...names, ...names.map((n) => `${n}-isolated`)].map((n) => `--project=${n}`).join(' ');
}

function clientConfig(p, facts) {
  const web = p.systems.find((s) => s.kind === 'web');
  const api = p.systems.find((s) => s.kind === 'api');
  const further = furtherSystems(p);
  const envs = p.environments
    .map((env) => {
      const parts = [];
      if (web?.urls[env]) parts.push(`web: { baseUrl: '${web.urls[env]}' }`);
      if (api?.urls[env]) parts.push(`api: { baseUrl: '${api.urls[env]}' }`);
      const systems = further
        .filter((s) => s.urls[env])
        .map((s) => `'${s.name}': { baseUrl: '${s.urls[env]}' }`);
      if (systems.length) parts.push(`systems: { ${systems.join(', ')} }`);
      return `    ${env.includes('-') ? `'${env}'` : env}: {${parts.length ? ` ${parts.join(', ')} ` : ''}},`;
    })
    .join('\n');
  const perf = facts.has('performance-critical');
  const modules = [];
  if (web) modules.push(`web: { pageReadyBudgetMs: ${perf ? 2_500 : 4_000} }`);
  const mobile = mobileConfig(p, web);
  if (mobile) modules.push(`mobile: { ${mobile} }`);
  if (api) modules.push(`api: { requestBudgetMs: ${perf ? 800 : 1_500}, maxCapturedExchanges: 5 }`);
  const fallback = web ? `    web: { baseUrl: 'https://example.invalid/' },\n` : '';
  const apiFallback = api ? `    api: { baseUrl: 'https://example.invalid/' },\n` : '';
  // Lenses over journeys (#74): wanted and built, report-only until the baseline is clean (then enforce).
  // Lenses follow the selected packs (#360, #361), so a pack added by a client override enables its lens.
  const LENS_PACKS = {
    'render-lens': 'render',
    'accessibility-lens': 'a11y',
    'responsive-lens': 'responsive',
    'visual-lens': 'visual',
  };
  const selected = new Set(selectPacks(p, facts).map((k) => k.key));
  const lenses = web
    ? Object.entries(LENS_PACKS)
        .filter(([pack]) => selected.has(pack))
        .map(([, lens]) => `${lens}: {}`)
    : [];
  const lensLine = lenses.length
    ? `    // Lenses report first; set enforce: true per lens once its baseline is clean.\n    lenses: { ${lenses.join(', ')} },\n`
    : '';
  const mainTags = p.cadence === 'continuous' ? `['@smoke']` : `['@smoke', '@e2e']`;
  const systemsLine = further.length
    ? `    // Further products (#472): each runs its domains' tests in its own projects.\n    systems: { ${further
        .map(
          (s) =>
            `'${s.name}': { kind: '${s.kind}', domains: [${s.domains.map((d) => `'${d}'`).join(', ')}] }`,
        )
        .join(', ')} },\n`
    : '';
  return `import { defineClientConfig } from '@framework';

// Generated once by the framework generator from profile.json; edit freely afterwards.
export default defineClientConfig({
  name: '${p.client}',
  defaults: {
${fallback}${apiFallback}${systemsLine}    modules: { ${modules.join(', ')} },
    adapters: ${adapterConfig(p)},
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
  const all = loadPacks();
  const selected = all.filter((pack) => {
    const cap = caps.find((c) => c.key === pack.capability);
    return (
      cap &&
      p.wants.includes(cap.key) &&
      usesKeystone(cap, p.constraints.existingTools, p.constraints.tools) &&
      pack.needsFacts.every((f) => facts.has(f))
    );
  });
  // Client overrides (#361) add or remove packs, each with a reason and an owner.
  const keys = new Set(selected.map((k) => k.key));
  for (const o of overrides.packs) {
    if (o.action === 'remove') keys.delete(o.key);
    else if (all.some((k) => k.key === o.key)) keys.add(o.key);
  }
  return all.filter((k) => keys.has(k.key));
}

const fill = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? `{{${k}}}`);

/** Writes every selected pack's scaffolds, once each; returns the scaffold count per pack. */
function scaffolds(p, facts, created) {
  const clientDir = repoDir ?? path.join(outRoot, p.client);

  const kindsOf = (d) => new Set(d.systems.map((n) => p.systems.find((s) => s.name === n)?.kind));
  for (const d of p.domains)
    for (const dir of ['ui', 'flows', 'api', 'data'])
      writeOnce(path.join(clientDir, 'domains', d.name, dir, '.gitkeep'), '', created);
  const counts = {};
  // Every file a pack would write, grouped by pack, domain and journey: a group the team already
  // finished (one of its scaffolds is now a .spec.ts) writes nothing again, not even its starter
  // scripts (#600, #608).
  const groups = new Map();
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
        for (const vars of items) {
          const key = `${pack.key}|${d.name}|${vars.slug ?? ''}`;
          if (!groups.has(key)) groups.set(key, { pack: pack.key, files: [] });
          groups
            .get(key)
            .files.push({ file: path.join(clientDir, fill(sc.path, vars)), content: fill(template, vars) });
        }
      }
    }
  }
  for (const { pack, files } of groups.values()) {
    // The strategy counts the cases a pack plans for this client, written now, still a scaffold or
    // already finished: the same on every rebuild (#608).
    counts[pack] += files.filter(({ file }) => file.endsWith('.scaffold.ts')).length;
    const finished = files.some(
      ({ file }) => file.endsWith('.scaffold.ts') && existsSync(file.replace(/\.scaffold\.ts$/, '.spec.ts')),
    );
    if (finished) continue;
    for (const { file, content } of files) writeOnce(file, content, created);
  }
  return counts;
}

const cell = (s) => String(s).replace(/\|/g, '\\|');

/** Planning sections of the strategy (#381), rendered from profile.plan. */
function planSections(p) {
  const plan = planSchema.parse(p.plan ?? {});
  const lines = [
    '',
    '## Quality plan',
    '',
    `**Lifecycle:** ${plan.lifecycle ?? 'not stated'} · **QA operating model:** ${plan.operatingModel ?? 'not stated'}${plan.integrity ? ` · **Integrity:** ${plan.integrity.standard} ${plan.integrity.level}` : ''}`,
  ];
  if (plan.roles)
    lines.push(
      '',
      `**Strategy owner:** ${plan.roles.strategy} · **Defect triage:** ${plan.roles.triage} · **Acceptance:** ${plan.roles.acceptance.join(', ')}`,
    );
  if (plan.approaches.length)
    lines.push('', '**Approaches:**', '', ...plan.approaches.map((a) => `- ${a.name}: ${a.why}`));
  if (plan.estimation)
    lines.push(
      '',
      `**Estimation:** ${plan.estimation.methods.join(', ')}. Assumptions: ${plan.estimation.assumptions}`,
    );
  if (plan.risks.length)
    lines.push(
      '',
      '## Product risks',
      '',
      '| Risk | Domain | L × I | Owner | Mitigation |',
      '| --- | --- | --- | --- | --- |',
      ...[...plan.risks]
        .sort((a, b) => b.likelihood * b.impact - a.likelihood * a.impact || a.id.localeCompare(b.id))
        .map(
          (r) =>
            `| ${r.id}: ${cell(r.risk)} | ${r.domain} | ${r.likelihood} × ${r.impact} = ${r.likelihood * r.impact} | ${cell(r.owner)} | ${cell(r.mitigation)} |`,
        ),
    );
  if (plan.entryCriteria.length || plan.exitCriteria.length)
    lines.push(
      '',
      '## Entry and exit criteria',
      '',
      ...plan.entryCriteria.map((c) => `- Entry: ${c}`),
      ...plan.exitCriteria.map((c) => `- Exit: [${c.kpi}](../../docs/kpis.md#${c.kpi}) ${c.target}`),
    );
  const decided = Object.entries(plan.characteristics);
  if (decided.length)
    lines.push(
      '',
      '## Quality characteristics (ISO/IEC 25010:2023)',
      '',
      '| Characteristic | Scope | Target or reason |',
      '| --- | --- | --- |',
      ...decided.map(([c, d]) => `| ${c} | ${d.scope} | ${cell(d.scope === 'in' ? d.target : d.reason)} |`),
    );
  if (plan.platforms.length)
    lines.push(
      '',
      '## Platforms',
      '',
      ...plan.platforms.map((x) => `- ${x.name}${x.share === undefined ? '' : ` (${x.share}% of usage)`}`),
    );
  if (plan.kpis.length)
    lines.push(
      '',
      '## KPIs',
      '',
      '| KPI | Target | Owner |',
      '| --- | --- | --- |',
      ...plan.kpis.map(
        (k) => `| [${k.id}](../../docs/kpis.md#${k.id}) | ${cell(k.target)} | ${cell(k.owner)} |`,
      ),
    );
  return lines;
}

function strategy(p, facts, rules, caps, packCounts = {}, gaps = []) {
  const wanted = caps.filter((c) => p.wants.includes(c.key));
  const unknown = p.wants.filter((w) => !caps.some((c) => c.key === w));
  const applicable = rules.filter((r) => effective(r, facts));
  const applicableIds = new Set(applicable.map((r) => r.id));
  const ruleDecisions = new Map(
    decisions(p, facts, rules)
      .filter((d) => d.kind === 'rule')
      .map((d) => [d.key, d]),
  );
  const lines = [
    `# Test strategy — ${p.client}`,
    '',
    `Generated by Keystone's framework generator from \`profile.json\`; regenerate with \`npm run ks -- init --profile clients/${p.client}/profile.json\`. Do not edit by hand.`,
    '',
    `**Context:** ${p.summary}`,
    '',
    `**Profile facts:** ${[...facts].sort((a, b) => a.localeCompare(b, 'en')).join(', ')} · **Environments:** ${p.environments.join(', ')} · **Release cadence:** ${p.cadence} · **CI:** ${p.constraints.ci} · **AI:** ${p.constraints.aiEnabled ? 'enabled as a supervised adapter (AIG rules apply)' : 'not used (ADR 0011)'}`,
    ...planSections(p),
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
    const { tool, reason } = chooseTool(c, p.constraints.existingTools, p.constraints.tools);
    lines.push(
      `| ${c.name} | ${c.level} | ${tool} | ${reason} | ${
        c.status !== 'built'
          ? `planned (${c.card})`
          : usesKeystone(c, p.constraints.existingTools, p.constraints.tools)
            ? 'built'
            : "client's tool; results via npm run import:results"
      } |`,
    );
  }
  const missing = wanted.filter((c) => c.status !== 'built');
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
        `| ${k.name} | ${k.levels.join(', ')} | ${k.types.join(', ')} | ${k.scaffolds.length ? packCounts[k.key] : 'configuration'} | ${k.rules.filter((id) => applicableIds.has(id)).join(', ') || '—'} |`,
    ),
  );
  if (overrides.rules.length || overrides.packs.length)
    lines.push(
      '',
      '## Deviations (client overrides)',
      '',
      ...[
        ...overrides.rules.map((o) => `- rule ${o.id} ${o.action}d by ${o.owner}: ${o.reason}`),
        ...overrides.packs.map(
          (o) =>
            `- pack ${o.key} ${o.action === 'add' ? 'added' : 'removed'} by ${o.owner}: ${o.reason}${o.key.endsWith('-lens') ? ' (client.config.ts is client-owned: adjust `lenses` there if it was generated before this override)' : ''}`,
        ),
      ],
    );
  lines.push('', '## Gaps between wants and what is built', '');
  lines.push(
    missing.length
      ? missing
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
    '## Planning gaps',
    '',
    gaps.length
      ? [
          'Data the applicable rules need and `profile.json` (`plan`) lacks; `must` gaps fail `ks init --strict`.',
          '',
          ...[...gaps]
            .sort((a, b) => (a.level === b.level ? 0 : a.level === 'must' ? -1 : 1))
            .map((g) => `- **${g.rule}** (${g.level}): ${g.gap}`),
        ].join('\n')
      : '- None: the plan carries everything the applicable rules check.',
    '',
    `## Applicable rules (${applicable.length})`,
    '',
    'Selected rule IDs and why each applies, as audit references. The rules themselves stay sealed in the licensed Keystone runtime (ADR 0022).',
    '',
    '| Rule ID | Applies because |',
    '| --- | --- |',
    ...applicable.map((r) => {
      const decision = ruleDecisions.get(r.id);
      if (!decision) fail(`Missing decision for applicable rule ${r.id}`);
      return `| ${r.id} | ${cell(decision.why)} |`;
    }),
  );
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
// --repo <dir>: a client framework repository (ADR 0015): workspace at its root, Keystone as a library.
const repoDir = opt('repo') ? path.resolve(opt('repo')) : undefined;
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
const clientDir = repoDir ?? path.join(outRoot, p.client);

// Rule engine (#361): client overrides tune rules and packs, each with a reason and an owner.
const overrideSchema = z.object({
  rules: z
    .array(
      z.object({
        id: z.string(),
        action: z.enum(['enable', 'disable']),
        reason: z.string().min(10),
        owner: z.string().min(1),
      }),
    )
    .default([]),
  packs: z
    .array(
      z.object({
        key: z.string(),
        action: z.enum(['add', 'remove']),
        reason: z.string().min(10),
        owner: z.string().min(1),
      }),
    )
    .default([]),
});
const overridesFile = path.join(clientDir, 'keystone.rules.json');
const overrides = overrideSchema.parse(
  existsSync(overridesFile) ? JSON.parse(readFileSync(overridesFile, 'utf8')) : {},
);
const ruleOverride = new Map(overrides.rules.map((o) => [o.id, o]));
const effective = (r, facts) =>
  ruleOverride.has(r.id) ? ruleOverride.get(r.id).action === 'enable' : applies(r, facts);
const byOverride = (o) => `override by ${o.owner}: ${o.reason}`;

/** Every setup decision with the want, fact, rule or override behind it (ks rules explain). */
function decisions(p, facts, rules) {
  const out = [];
  for (const k of selectPacks(p, facts)) {
    const o = overrides.packs.find((x) => x.key === k.key);
    out.push({
      kind: 'pack',
      key: k.key,
      why: o
        ? byOverride(o)
        : `wanted ${k.capability}${k.needsFacts.length ? ` with ${k.needsFacts.join(', ')}` : ''}`,
    });
  }
  for (const c of caps.filter((x) => p.wants.includes(x.key))) {
    const { tool, reason } = chooseTool(c, p.constraints.existingTools, p.constraints.tools);
    out.push({ kind: 'tool', key: c.key, value: tool, why: reason });
  }
  for (const r of rules.filter((x) => effective(x, facts))) {
    const o = ruleOverride.get(r.id);
    const w = r.appliesWhen;
    out.push({
      kind: 'rule',
      key: r.id,
      why: o
        ? byOverride(o)
        : w
          ? `facts: ${[...(w.all ?? []), ...(w.any ?? [])].join(', ')}`
          : 'always applies',
    });
  }
  for (const o of overrides.rules.filter((x) => x.action === 'disable'))
    out.push({ kind: 'rule-disabled', key: o.id, why: byOverride(o) });
  for (const o of overrides.packs.filter((x) => x.action === 'remove'))
    out.push({ kind: 'pack-removed', key: o.key, why: byOverride(o) });
  return out;
}

const created = [];

// Systems under test (#664): from the profile's `runs` and the pinned catalogue; checked before any
// file is written, so an unknown entry or a floating tag leaves nothing half-generated.
let sut = null;
let stories = null;
try {
  sut = sutCompose(p, loadSystems(root), root);
  // Approved stories (#670), recorded beside the profile and installed with every release.
  if (opt('stories'))
    stories = checkStories(JSON.parse(readFileSync(path.resolve(opt('stories')), 'utf8')), p);
} catch (e) {
  fail(e.message);
}

mkdirSync(clientDir, { recursive: true });
writeFileSync(path.join(clientDir, 'profile.json'), `${JSON.stringify(p, null, 2)}\n`);
const modules = [
  ...new Set([
    // Support module every framework needs: factories and cleanup (DAT-001, DAT-002).
    'data',
    ...caps
      .filter(
        (c) => p.wants.includes(c.key) && usesKeystone(c, p.constraints.existingTools, p.constraints.tools),
      )
      .map((c) => c.module),
    // Packs added by client overrides bring their module.
    ...selectPacks(p, facts)
      .map((k) => caps.find((c) => c.key === k.capability)?.module)
      .filter(Boolean),
  ]),
].sort((a, b) => a.localeCompare(b, 'en'));
const adapters = [
  'reporters/json',
  ...(CI[p.constraints.ci] ? [CI[p.constraints.ci].dir] : []),
  ...(SECRETS[p.constraints.secrets].example ? [`secrets/${p.constraints.secrets}`] : []),
  ...(TEST_MANAGEMENT[p.constraints.testManagement]
    ? [`test-management/${p.constraints.testManagement}`]
    : []),
  ...(NOTIFIERS[p.constraints.notifications] ? [`notifiers/${p.constraints.notifications}`] : []),
  ...(TRACKERS[p.constraints.tracker] ? [`trackers/${TRACKERS[p.constraints.tracker].dir}`] : []),
];
// The client's pipeline (shared gates only): in place in a client repo, under ci/ otherwise.
const ciEntry = CI[p.constraints.ci];
// A repo-only pipeline (GitHub Actions) is written only when generating a client repo.
if (ciEntry?.template && (repoDir || !ciEntry.repoPath)) {
  const { template: t, repoPath } = ciEntry;
  writeOnce(
    repoDir && repoPath ? path.join(repoDir, repoPath) : path.join(clientDir, 'ci', t),
    readFileSync(path.join(root, 'templates/ci', t), 'utf8')
      .replaceAll('{{CLIENT}}', p.client)
      .replaceAll('{{ENV}}', p.environments[0])
      .replaceAll('{{PLAYWRIGHT}}', createRequire(import.meta.url)('@playwright/test/package.json').version)
      // Secrets provider authentication (#32), commented until the team enables the adapter.
      .replaceAll(
        '  # {{SECRETS_PERMISSIONS}}\n',
        ciLines(
          SECRETS[p.constraints.secrets].permissions,
          '  ',
          `${SECRETS[p.constraints.secrets].title} (SECRETS.md):`,
        ),
      )
      .replaceAll(
        '      # {{SECRETS_ENV}}\n',
        ciLines(SECRETS[p.constraints.secrets].env, '      ', 'Secrets (SECRETS.md):'),
      )
      .replaceAll(
        '      # {{SECRETS_STEPS}}\n',
        ciLines(
          SECRETS[p.constraints.secrets].steps,
          '      ',
          `${SECRETS[p.constraints.secrets].title}: uncomment with the adapter in client.config.ts (SECRETS.md).`,
        ),
      )
      // The projects shared CI runs: browser and API; perf and security stay local (#429).
      .replaceAll('{{CI_PROJECTS}}', ciProjects(p)),
    created,
  );
}
// Deploy-triggered verification (#261): the client repo's workflow and the job application repos copy.
// Gitea and Forgejo run the same deploy workflow from their folder; cleanup uses GitHub's API only.
const WORKFLOWS = {
  'github-actions': '.github/workflows',
  gitea: '.gitea/workflows',
  forgejo: '.forgejo/workflows',
};
if (repoDir && WORKFLOWS[p.constraints.ci]) {
  const workflows = WORKFLOWS[p.constraints.ci];
  const projects = ciProjects(p);
  const render = (t) =>
    readFileSync(path.join(root, 'templates/ci', t), 'utf8')
      .replaceAll('{{CLIENT}}', p.client)
      .replaceAll('{{REPO}}', `<owner>/${path.basename(repoDir)}`)
      .replaceAll('{{CI_PROJECTS}}', projects);
  writeOnce(path.join(repoDir, workflows, 'keystone-deploy.yml'), render('keystone-deploy.yml'), created);
  if (p.constraints.ci === 'github-actions') {
    writeOnce(path.join(repoDir, 'ci/after-deploy.yml'), render('after-deploy.yml'), created);
    // Weekly storage cleanup (#262): old artifacts and unused caches, run history kept.
    writeOnce(path.join(repoDir, '.github/workflows/keystone-cleanup.yml'), render('cleanup.yml'), created);
  }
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
const kpis = JSON.parse(readFileSync(path.join(root, 'catalogue/kpis.json'), 'utf8')).kpis;
const planned = planGaps(
  p,
  facts,
  rules.filter((r) => effective(r, facts)),
  kpis,
);
writeFileSync(path.join(clientDir, 'TEST-STRATEGY.md'), strategy(p, facts, rules, caps, packCounts, planned));
writeFileSync(path.join(clientDir, 'QAOPS.md'), qaops(p));
// Regenerated every time and reproducible (no timestamps): the same inputs give the same decisions.
writeFileSync(
  path.join(clientDir, 'keystone.decisions.json'),
  `${JSON.stringify({ client: p.client, facts: [...facts].sort((a, b) => a.localeCompare(b, 'en')), decisions: decisions(p, facts, rules) }, null, 2)}\n`,
);

// Client framework repository (ADR 0015): scaffold files once, then they belong to the client.
if (repoDir) {
  const ip = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const vars = {
    CLIENT: p.client,
    KEYSTONE_VERSION: ip.version,
    SECRETS: SECRETS[p.constraints.secrets].title,
    SECRETS_ADAPTER: p.constraints.secrets,
    // The library under its registry name, aliased so client code always imports @keystone/runtime.
    RUNTIME: opt('runtime') ?? `npm:${ip.keystoneRuntime.package}@^${ip.version}`,
    SCOPE: ip.keystoneRuntime.scope,
    REGISTRY: ip.keystoneRuntime.registry,
    // Exactly the Playwright Keystone was built and tested with: reproducible client runs.
    PLAYWRIGHT: createRequire(import.meta.url)('@playwright/test/package.json').version,
    TYPESCRIPT: ip.devDependencies.typescript,
    // The lint toolchain Keystone's own rules are proven with (#406).
    ESLINT: ip.devDependencies.eslint,
    ESLINT_JS: ip.devDependencies['@eslint/js'],
    ESLINT_PLAYWRIGHT: ip.devDependencies['eslint-plugin-playwright'],
    TYPESCRIPT_ESLINT: ip.devDependencies['typescript-eslint'],
    // The projects shared CI runs (npm run test:ci): browser and API; perf and security stay local (#429).
    CI_PROJECTS: ciProjects(p),
  };
  const tdir = path.join(root, 'templates/client');
  for (const f of readdirSync(tdir)) {
    const text = readFileSync(path.join(tdir, f), 'utf8').replace(
      /\{\{(\w+)\}\}/g,
      (_, k) => vars[k] ?? `{{${k}}}`,
    );
    writeOnce(
      // Dotfiles are kept without the dot in templates/client so they are visible there.
      path.join(repoDir, ['gitignore', 'npmrc', 'sonarcloud.properties'].includes(f) ? `.${f}` : f),
      text,
      created,
    );
  }
  // Native suites drive Appium through WebdriverIO, the version Keystone's native session is built for.
  const pkgFile = path.join(repoDir, 'package.json');
  if (wantsNative(p) && created.includes(pkgFile)) {
    const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
    pkg.devDependencies = Object.fromEntries(
      Object.entries({ ...pkg.devDependencies, webdriverio: ip.keystoneRuntime.drivers.webdriverio }).sort(
        ([a], [b]) => a.localeCompare(b, 'en'),
      ),
    );
    writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  }
  // --lock (delivery builds): the delivery carries package-lock.json so CI installs exactly what was
  // tested (npm ci, no lifecycle scripts). Needs registry access; without it the team commits the
  // lock after their first install.
  const lockFile = path.join(repoDir, 'package-lock.json');
  if (argv.includes('--lock') && created.includes(pkgFile) && !existsSync(lockFile)) {
    const lock = spawnSync(
      nodeBin,
      [npmCli(), 'install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
      { cwd: repoDir, encoding: 'utf8' },
    );
    if (lock.status !== 0)
      console.warn(
        `package-lock.json not created (${(lock.stderr || '').trim().split('\n').at(-1)}); run npm install and commit it before the first CI run`,
      );
  }
}

// Regenerated like keystone.json: the systems and their versions are Keystone's, chosen by the profile.
if (sut) {
  const file = path.join(clientDir, 'compose/sut.yaml');
  mkdirSync(path.dirname(file), { recursive: true });
  // Vendored bundles go beside it, replaced whole: their versions are the catalogue's.
  for (const dir of sut.bundles) {
    rmSync(path.join(clientDir, 'compose', dir), { recursive: true, force: true });
    cpSync(path.join(root, 'catalogue/systems', dir), path.join(clientDir, 'compose', dir), {
      recursive: true,
    });
  }
  writeFileSync(
    file,
    `# Systems under test, generated from profile.json and catalogue/systems.json (#664): npx keystone sut up.\n# Versions are pinned there; change the profile's \`runs\`, not this file.${
      unrun(p).length ? `\n# Not run here (reached at their URLs): ${unrun(p).join(', ')}.` : ''
    }${toYaml(sut)}\n`,
  );
  if (!created.includes(file)) created.push(file);
}
if (stories) {
  const file = path.join(clientDir, 'requirements/stories.json');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(stories, null, 2)}\n`);
  if (!created.includes(file)) created.push(file);
}
if (sut && localTracker(p)) {
  const file = path.join(clientDir, 'compose/seed.mjs');
  writeFileSync(
    file,
    readFileSync(path.join(root, 'templates/seed-tracker.mjs'), 'utf8').replaceAll('{{CLIENT}}', p.client),
  );
  if (!created.includes(file)) created.push(file);
  const pkgFile = path.join(clientDir, 'package.json');
  if (existsSync(pkgFile)) {
    const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
    pkg.scripts = { ...pkg.scripts, 'sut:seed': 'node compose/seed.mjs' };
    writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  }
}

console.log(
  `${p.client}: ${created.length} files created, strategy and keystone.json written (${modules.join(', ') || 'no built modules'})`,
);
console.log(
  `applicable rules: ${rules.filter((r) => effective(r, facts)).length} of ${rules.length}; facts: ${[...facts].sort((a, b) => a.localeCompare(b, 'en')).join(', ')}`,
);
const mustGaps = planned.filter((g) => g.level === 'must');
console.log(`planning gaps: ${planned.length} (${mustGaps.length} must)`);
if (argv.includes('--strict') && mustGaps.length) fail(mustGaps.map((g) => `${g.rule}: ${g.gap}`).join('\n'));
