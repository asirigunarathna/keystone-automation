import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { loadRules, PROJECT_ROOT } from '../../src/core';

// The generator, rule base and catalogue are IP: present in the Keystone repo, absent in client exports.
const script = path.join(PROJECT_ROOT, 'scripts/generate-client.mjs');
const example = path.join(PROJECT_ROOT, 'catalogue/profile.example.json');
test.skip(
  !fs.existsSync(script) || !fs.existsSync(example),
  'framework generator not present (client export)',
);

const generate = (profile: string, out: string) =>
  spawnSync('node', [script, '--profile', profile, '--out', out], { cwd: PROJECT_ROOT, encoding: 'utf8' });

test.describe('framework generator (#295)', () => {
  let out: string;
  test.beforeEach(() => {
    out = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-gen-'));
  });
  test.afterEach(() => fs.rmSync(out, { recursive: true, force: true }));

  test('turns a profile into a domain workspace, config and strategy', () => {
    const run = generate(example, out);
    expect(run.status, run.stderr).toBe(0);
    const client = path.join(out, 'acme');
    for (const f of [
      'profile.json',
      'keystone.json',
      'client.config.ts',
      'TEST-STRATEGY.md',
      'shared/fixtures/index.ts',
    ]) {
      expect(fs.existsSync(path.join(client, f)), f).toBe(true);
    }
    expect(
      fs.existsSync(path.join(client, 'domains/checkout/tests/web/pay-with-a-saved-card.scaffold.ts')),
    ).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(client, 'keystone.json'), 'utf8')).modules).toEqual([
      'a11y',
      'api',
      'api-layers',
      'data',
      'render',
      'security',
      'web',
    ]);
    // Test packs (#360): OpenAPI adds contract (L0–L2) and workflow (L4) scaffolds; the strategy lists the packs.
    expect(
      fs.existsSync(path.join(client, 'domains/checkout/tests/api/checkout-workflows.scaffold.ts')),
    ).toBe(true);
    expect(fs.readFileSync(path.join(client, 'TEST-STRATEGY.md'), 'utf8')).toContain(
      '| Stateful API workflows (L4) | API L4 |',
    );
    // One passive security baseline per web front end (#45).
    expect(fs.existsSync(path.join(client, 'domains/checkout/tests/security/baseline.scaffold.ts'))).toBe(
      true,
    );
    // Wanted lenses are on in report mode (#74).
    expect(fs.readFileSync(path.join(client, 'client.config.ts'), 'utf8')).toContain(
      'lenses: { render: {}, a11y: {} }',
    );
  });

  test('selects rules by profile facts and keeps the client’s existing tools', () => {
    generate(example, out);
    const strategy = fs.readFileSync(path.join(out, 'acme/TEST-STRATEGY.md'), 'utf8');
    expect(strategy).toContain('| LAY-003 | facts: openapi |'); // OpenAPI present → contracts from the spec
    expect(strategy).toContain('| AIG-001 | always applies |'); // deterministic by default always applies
    expect(strategy).not.toContain('AIG-002'); // AI disabled in the profile
    const openApiRule = loadRules().find((r) => r.id === 'LAY-003')!;
    expect(strategy).toContain('| LAY-003 | facts: openapi |');
    expect(strategy).not.toContain(openApiRule.rationale);
    expect(strategy).not.toContain(openApiRule.title);
    expect(strategy).not.toContain(openApiRule.statement);
    const { decisions } = JSON.parse(fs.readFileSync(path.join(out, 'acme/keystone.decisions.json'), 'utf8'));
    const selected = new Set(
      decisions.filter((d: { kind: string }) => d.kind === 'rule').map((d: { key: string }) => d.key),
    );
    loadRules()
      .filter((rule) => !selected.has(rule.id))
      .forEach((rule) => expect(strategy, `unselected rule ${rule.id}`).not.toContain(rule.id));
    expect(strategy).toMatch(/\| Load and performance \| System \| jmeter \| kept/);
    // Performance is built, but the client keeps JMeter: no k6 module or scaffolds, results via import.
    expect(strategy).toMatch(
      /\| Load and performance \|.*\| client's tool; results via npm run import:results \|/,
    );
    expect(fs.existsSync(path.join(out, 'acme/perf'))).toBe(false);
  });

  test('a client without its own load tool gets the perf module and k6 starters (#24)', () => {
    const profile = JSON.parse(fs.readFileSync(example, 'utf8'));
    profile.constraints.existingTools = [];
    const file = path.join(out, 'profile.json');
    fs.writeFileSync(file, JSON.stringify(profile));
    generate(file, out);
    expect(JSON.parse(fs.readFileSync(path.join(out, 'acme/keystone.json'), 'utf8')).modules).toContain(
      'perf',
    );
    expect(fs.readFileSync(path.join(out, 'acme/perf/checkout-browse.js'), 'utf8')).toContain(
      '__ENV.BASE_URL',
    );
    expect(fs.existsSync(path.join(out, 'acme/domains/checkout/tests/perf/checkout-load.scaffold.ts'))).toBe(
      true,
    );
  });

  test('the client CI system selects its adapter and pipeline template (#31)', () => {
    const profile = JSON.parse(fs.readFileSync(example, 'utf8'));
    profile.constraints.ci = 'gitlab';
    const file = path.join(out, 'profile.json');
    fs.writeFileSync(file, JSON.stringify(profile));
    generate(file, out);
    expect(JSON.parse(fs.readFileSync(path.join(out, 'acme/keystone.json'), 'utf8')).adapters).toContain(
      'ci/gitlab',
    );
    const gitlab = fs.readFileSync(path.join(out, 'acme/ci/.gitlab-ci.yml'), 'utf8');
    expect(gitlab).toContain("CLIENT: 'acme'");
    // #261: GitLab deploys trigger the deploy verification (open source option, ADR 0017).
    expect(gitlab).toContain('rules: [{ if: $CI_PIPELINE_SOURCE == "trigger" && $KEYSTONE_DEPLOY_ENV }]');
  });

  test('client overrides tune rules and packs, recorded with reason and owner (#361)', () => {
    fs.mkdirSync(path.join(out, 'acme'), { recursive: true });
    fs.writeFileSync(
      path.join(out, 'acme/keystone.rules.json'),
      JSON.stringify({
        rules: [
          {
            id: 'AIG-002',
            action: 'enable',
            reason: 'Client wants supervised AI triage',
            owner: 'Acme QA lead',
          },
        ],
        packs: [
          { key: 'visual-lens', action: 'add', reason: 'Brand sign-off on checkout', owner: 'Acme QA lead' },
        ],
      }),
    );
    generate(example, out);
    const { decisions } = JSON.parse(fs.readFileSync(path.join(out, 'acme/keystone.decisions.json'), 'utf8'));
    expect(decisions).toContainEqual({
      kind: 'pack',
      key: 'visual-lens',
      why: 'override by Acme QA lead: Brand sign-off on checkout',
    });
    expect(decisions).toContainEqual({
      kind: 'rule',
      key: 'LAY-003',
      why: 'facts: openapi',
    });
    expect(decisions.find((d: { key: string }) => d.key === 'performance')).toMatchObject({
      kind: 'tool',
      value: 'jmeter',
    });
    expect(fs.readFileSync(path.join(out, 'acme/client.config.ts'), 'utf8')).toContain('visual: {}');
    expect(fs.readFileSync(path.join(out, 'acme/TEST-STRATEGY.md'), 'utf8')).toContain(
      '- rule AIG-002 enabled by Acme QA lead',
    );
    expect(fs.readFileSync(path.join(out, 'acme/TEST-STRATEGY.md'), 'utf8')).toContain(
      '| AIG-002 | override by Acme QA lead: Client wants supervised AI triage |',
    );
  });

  test('a rebuild never brings back a scaffold the team already finished as a spec (#600)', () => {
    const repo = path.join(out, 'acme-test-automation');
    const finished = path.join(repo, 'domains/checkout/tests/web/pay-with-a-saved-card.spec.ts');
    fs.mkdirSync(path.dirname(finished), { recursive: true });
    fs.writeFileSync(finished, '// written by the team\n');
    const res = spawnSync('node', [script, '--profile', example, '--repo', repo, '--runtime', '^9.9.9'], {
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
    expect(fs.existsSync(finished.replace('.spec.ts', '.scaffold.ts'))).toBe(false);
    expect(fs.readFileSync(finished, 'utf8')).toBe('// written by the team\n');
    expect(fs.existsSync(path.join(repo, 'domains/checkout/tests/api/checkout-workflows.scaffold.ts'))).toBe(
      true,
    );
  });

  test('a finished pack brings back none of its files, starter scripts included (#608)', () => {
    const repo = path.join(out, 'acme-test-automation');
    const finished = path.join(repo, 'domains/checkout/tests/perf/checkout-load.spec.ts');
    fs.mkdirSync(path.dirname(finished), { recursive: true });
    fs.writeFileSync(finished, '// written by the team\n');
    // k6 chosen for load, so the performance pack (spec scaffold and k6 starter) is selected.
    const profile = JSON.parse(fs.readFileSync(example, 'utf8'));
    profile.constraints = { ...profile.constraints, tools: { performance: 'k6' } };
    const withK6 = path.join(out, 'profile-k6.json');
    fs.writeFileSync(withK6, JSON.stringify(profile));
    const fresh = path.join(out, 'fresh');
    spawnSync('node', [script, '--profile', withK6, '--repo', fresh, '--runtime', '^9.9.9'], {
      encoding: 'utf8',
    });
    expect(
      fs.existsSync(path.join(fresh, 'perf/checkout-browse.js')),
      'a fresh client gets the starter',
    ).toBe(true);
    const res = spawnSync('node', [script, '--profile', withK6, '--repo', repo, '--runtime', '^9.9.9'], {
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
    expect(fs.existsSync(path.join(repo, 'domains/checkout/tests/perf/checkout-load.scaffold.ts'))).toBe(
      false,
    );
    expect(fs.existsSync(path.join(repo, 'perf/checkout-browse.js'))).toBe(false);
  });

  test('--repo generates a client framework repository on the Keystone library, without Keystone source (#363)', () => {
    const repo = path.join(out, 'acme-test-automation');
    const res = spawnSync('node', [script, '--profile', example, '--repo', repo, '--runtime', '^9.9.9'], {
      encoding: 'utf8',
    });
    expect(res.status).toBe(0);
    const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
    expect(pkg.devDependencies['@keystone/runtime']).toBe('^9.9.9');
    expect(pkg.devDependencies['@playwright/test']).toMatch(/^\d+\.\d+\.\d+$/); // pinned exactly
    expect(pkg.devDependencies).not.toHaveProperty('webdriverio'); // only native suites need it
    expect(fs.readFileSync(path.join(repo, 'playwright.config.ts'), 'utf8')).toContain(
      "from '@keystone/runtime/playwright'",
    );
    expect(fs.existsSync(path.join(repo, 'client.config.ts'))).toBe(true);
    expect(
      fs.existsSync(path.join(repo, 'domains/checkout/tests/web/pay-with-a-saved-card.scaffold.ts')),
    ).toBe(true);
    expect(fs.existsSync(path.join(repo, 'src'))).toBe(false);
    // DEL-004: the handover kit ships with every delivery, filled in for the client (#399).
    // Argo CD templates keep their own {{.app…}} placeholders; Keystone's are filled in.
    expect(fs.readFileSync(path.join(repo, 'DEPLOY-TRIGGERS.md'), 'utf8')).not.toMatch(/\{\{[A-Z_]+\}\}/);
    for (const doc of ['ONBOARDING.md', 'CONTRIBUTING.md', 'GLOSSARY.md', 'SECRETS.md', 'AGENTS.md'])
      expect(fs.readFileSync(path.join(repo, doc), 'utf8'), doc).not.toContain('{{');
    expect(fs.readFileSync(path.join(repo, 'ONBOARDING.md'), 'utf8')).toContain(
      'npx keystone design --client acme',
    );
    // #406: the repo lints with Keystone's preset on the toolchain Keystone is proven with.
    expect(pkg.scripts.verify).toBe('npm run lint && npm run typecheck && npm test');
    expect(pkg.devDependencies.eslint).toBe(
      JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')).devDependencies.eslint,
    );
    expect(fs.readFileSync(path.join(repo, 'eslint.config.mjs'), 'utf8')).toContain(
      "from '@keystone/runtime/eslint'",
    );
    // #168: GitHub Actions clients get the shared gates in place, least privilege, token from secrets.
    const workflow = fs.readFileSync(path.join(repo, '.github/workflows/keystone.yml'), 'utf8');
    expect(workflow).toContain("CLIENT: 'acme'");
    expect(workflow).toContain("vars.TEST_ENV || 'dev'");
    expect(workflow).toMatch(/permissions:\n {2}contents: read\n {2}packages: read/);
    expect(workflow).toContain('secrets.KEYSTONE_PACKAGES_TOKEN || github.token');
    expect(workflow).toContain('npm ci --ignore-scripts'); // #484: the delivered lock, no lifecycle scripts
    expect(workflow).toContain("vars.KEYSTONE_DESIGN_STRICT == 'true' && '--strict'"); // #419
    expect(workflow).toContain('npm run -s test:ci'); // #484: npm scripts, never npx
    expect(JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).scripts['test:ci']).toBe(
      'playwright test --pass-with-no-tests --project=web-chromium --project=api --project=web-chromium-isolated --project=api-isolated',
    ); // #429
    expect(workflow).toContain("if: hashFiles('compose/sut.yaml') != ''");
    // #445: the design check lists tests, which loads API specs from the running systems.
    expect(workflow.indexOf('npm run -s design')).toBeGreaterThan(workflow.indexOf('npm run -s sut:up'));
    expect(workflow).not.toContain('npx ');
    expect(workflow).not.toMatch(/\{\{[A-Z_]+\}\}/);
    // #261: application deploys start the deploy trigger here; app repos copy the dispatch job.
    const deploy = fs.readFileSync(path.join(repo, '.github/workflows/keystone-deploy.yml'), 'utf8');
    expect(deploy).toContain('RUN_TRIGGER: deploy');
    expect(deploy).toContain('npm run -s test:ci');
    expect(deploy).toMatch(/permissions:\n {2}contents: read\n {2}packages: read\n/);
    const after = fs.readFileSync(path.join(repo, 'ci/after-deploy.yml'), 'utf8');
    expect(after).toContain('gh workflow run keystone-deploy.yml --repo <owner>/acme-test-automation');
    expect(fs.readFileSync(path.join(repo, '.github/workflows/keystone-cleanup.yml'), 'utf8')).toContain(
      'npm run -s ks -- cleanup --repo "$GITHUB_REPOSITORY" --keep keystone-history-',
    ); // #262
    expect(`${deploy}${after}`).not.toMatch(/\{\{[A-Z_]+\}\}/);
    // #32: without a chosen provider, secrets come from CI and a local .env; no provider lines.
    expect(workflow).not.toContain('id-token');
    expect(fs.readFileSync(path.join(repo, 'SECRETS.md'), 'utf8')).toContain('CI secrets and a local .env');
    // The registry token comes from the environment, never the repository (#58).
    expect(fs.readFileSync(path.join(repo, '.npmrc'), 'utf8')).toContain('${KEYSTONE_PACKAGES_TOKEN}');
    // Generated API clients stay out of duplication analysis, so the first push passes the gate (#577).
    expect(fs.readFileSync(path.join(repo, '.sonarcloud.properties'), 'utf8')).toContain(
      'sonar.cpd.exclusions=**/*.generated.ts',
    );
  });

  test('the chosen password manager wires its adapter, CI authentication and guide (#32)', () => {
    const profile = JSON.parse(fs.readFileSync(example, 'utf8'));
    profile.constraints.secrets = 'aws-secrets-manager';
    profile.constraints.testManagement = 'testrail';
    const file = path.join(out, 'profile.json');
    fs.writeFileSync(file, JSON.stringify(profile));
    const repo = path.join(out, 'acme-secrets');
    const res = spawnSync('node', [script, '--profile', file, '--repo', repo, '--runtime', '^9.9.9'], {
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
    // Off until the team maps its keys, so a fresh delivery runs before any vault exists.
    expect(fs.readFileSync(path.join(repo, 'client.config.ts'), 'utf8')).toContain(
      "'aws-secrets-manager': {\n        enabled: false,\n        options: { map: { AUTH_ADMIN_PASSWORD: '<secret name>#password' } },",
    );
    expect(JSON.parse(fs.readFileSync(path.join(repo, 'keystone.json'), 'utf8')).adapters).toEqual(
      expect.arrayContaining(['secrets/aws-secrets-manager', 'test-management/testrail']),
    );
    // #117: results mirror to the team's test management tool once its settings are filled in.
    expect(fs.readFileSync(path.join(repo, 'client.config.ts'), 'utf8')).toContain(
      "'testrail': { enabled: false, options: { url: 'https://<org>.testrail.io', projectId: 0 } }",
    );
    const workflow = fs.readFileSync(path.join(repo, '.github/workflows/keystone.yml'), 'utf8');
    // OIDC role, commented until enabled: least privilege by default (SEC-005).
    expect(workflow).toMatch(
      /packages: read\n {2}# AWS Secrets Manager \(SECRETS.md\):\n {2}# id-token: write/,
    );
    expect(workflow).toContain('      # - uses: aws-actions/configure-aws-credentials@v6');
    expect(workflow).not.toMatch(/^\s+id-token: write/m);
    expect(workflow).not.toMatch(/\{\{[A-Z_]+\}\}/);
    expect(fs.readFileSync(path.join(repo, 'SECRETS.md'), 'utf8')).toContain(
      'The team chose **AWS Secrets Manager** (`aws-secrets-manager`)',
    );
  });

  test('native apps and cloud browsers come from the profile, on the chosen device cloud (#27, #116)', () => {
    const profile = JSON.parse(fs.readFileSync(example, 'utf8'));
    profile.constraints.deviceCloud = 'browserstack';
    profile.systems.push({ name: 'shop-app', kind: 'mobile' });
    profile.wants.push('mobile');
    const file = path.join(out, 'profile.json');
    fs.writeFileSync(file, JSON.stringify(profile));
    const repo = path.join(out, 'acme-mobile');
    const res = spawnSync('node', [script, '--profile', file, '--repo', repo, '--runtime', '^9.9.9'], {
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
    const config = fs.readFileSync(path.join(repo, 'client.config.ts'), 'utf8');
    expect(config).toContain("cloud: { adapter: 'browserstack', browsers: [{ browser: 'chrome' }");
    expect(config).toContain(
      "native: [{ platform: 'android', device: 'Google Pixel 8', app: 'bs://<app id>', cloud: 'browserstack' }]",
    );
    const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
    expect(pkg.devDependencies.webdriverio).toBe(
      JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')).keystoneRuntime.drivers
        .webdriverio,
    );
  });

  test('open-source choices: Gitea Actions, Infisical and Mattermost (ADR 0017)', () => {
    const profile = JSON.parse(fs.readFileSync(example, 'utf8'));
    Object.assign(profile.constraints, {
      ci: 'gitea',
      secrets: 'infisical',
      notifications: 'mattermost',
      testManagement: 'kiwi-tcms',
    });
    const file = path.join(out, 'profile.json');
    fs.writeFileSync(file, JSON.stringify(profile));
    const repo = path.join(out, 'acme-oss');
    const res = spawnSync('node', [script, '--profile', file, '--repo', repo, '--runtime', '^9.9.9'], {
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
    expect(fs.readFileSync(path.join(repo, '.gitea/workflows/keystone.yml'), 'utf8')).toContain(
      '# - run: npm install -g @infisical/cli',
    );
    expect(fs.existsSync(path.join(repo, '.gitea/workflows/keystone-deploy.yml'))).toBe(true);
    expect(fs.existsSync(path.join(repo, '.github'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(repo, 'keystone.json'), 'utf8')).adapters).toEqual(
      expect.arrayContaining([
        'ci/gitea-actions',
        'secrets/infisical',
        'notifiers/mattermost',
        'test-management/kiwi-tcms',
      ]),
    );
    const config = fs.readFileSync(path.join(repo, 'client.config.ts'), 'utf8');
    expect(config).toContain("'gitea-actions': {}");
    expect(config).toContain("'mattermost': { enabled: false }");
  });

  test('a product portfolio maps each further system to its domains, projects and CI (#472)', () => {
    const profile = JSON.parse(fs.readFileSync(example, 'utf8'));
    profile.systems.push(
      { name: 'code-web', kind: 'web', urls: { dev: 'https://code.dev.example.com/' } },
      { name: 'code-api', kind: 'api', urls: { dev: 'https://code.dev.example.com/api/v1/' } },
    );
    profile.domains.push(
      {
        name: 'code-accounts',
        risk: 'high',
        systems: ['code-web'],
        journeys: ['Register and confirm by email'],
      },
      {
        name: 'code-repositories',
        risk: 'high',
        systems: ['code-web', 'code-api'],
        journeys: ['Create a repository'],
      },
    );
    const file = path.join(out, 'profile.json');
    fs.writeFileSync(file, JSON.stringify(profile));
    const repo = path.join(out, 'acme-portfolio');
    const res = spawnSync('node', [script, '--profile', file, '--repo', repo, '--runtime', '^9.9.9'], {
      encoding: 'utf8',
    });
    expect(res.status, res.stderr).toBe(0);
    const config = fs.readFileSync(path.join(repo, 'client.config.ts'), 'utf8');
    expect(config).toContain(
      "systems: { 'code-web': { kind: 'web', domains: ['code-accounts', 'code-repositories'] }, 'code-api': { kind: 'api', domains: ['code-repositories'] } },",
    );
    expect(config).toContain(
      "systems: { 'code-web': { baseUrl: 'https://code.dev.example.com/' }, 'code-api': { baseUrl: 'https://code.dev.example.com/api/v1/' } }",
    );
    expect(JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).scripts['test:ci']).toBe(
      'playwright test --pass-with-no-tests --project=web-chromium --project=api --project=web-chromium-code-web --project=api-code-api --project=web-chromium-isolated --project=api-isolated --project=web-chromium-code-web-isolated --project=api-code-api-isolated',
    );
    // One domain on two web systems cannot know its address.
    profile.domains.push({ name: 'mixed', risk: 'low', systems: ['shop', 'code-web'] });
    fs.writeFileSync(file, JSON.stringify(profile));
    const bad = spawnSync('node', [script, '--profile', file, '--out', path.join(out, 'bad')], {
      encoding: 'utf8',
    });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('Domain mixed uses two web systems (shop, code-web)');
  });

  test('is idempotent and never overwrites hand-written files', () => {
    generate(example, out);
    const config = path.join(out, 'acme/client.config.ts');
    fs.writeFileSync(config, '// edited by hand\n');
    const again = generate(example, out);
    expect(again.stdout).toContain('0 files created');
    expect(fs.readFileSync(config, 'utf8')).toBe('// edited by hand\n');
  });

  test('rejects an invalid profile', () => {
    const bad = path.join(out, 'bad.json');
    fs.writeFileSync(bad, JSON.stringify({ client: 'Bad Name', summary: 'x' }));
    const run = generate(bad, out);
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('Invalid profile');
  });
});
