/**
 * Assessment scoring (ADR 0018, #489): eleven dimensions of docs/engagement/assessment.md scored
 * 1–5 from evidence by rules, a target per dimension, the route of sized Keystone steps that closes
 * each gap, and the integrations still missing with the steps to connect them. Pure: the same
 * evidence always gives the same scores. A dimension without evidence is "not assessed", never guessed.
 */

const SIZE_DAYS = { S: 0.5, M: 1.5, L: 4 };
const step = (text, size) => ({ text, size, days: SIZE_DAYS[size] });

/** Evidence → score per dimension, with what it saw, the target and the route when below it. */
export function scoreDimensions(e) {
  const tools = new Set(e.repos.flatMap((r) => r.tools.map((t) => t.tool)));
  const branches = new Set([...e.placed.flatMap((t) => t.branches), ...(e.moduleBranches ?? [])]);
  const ci = e.repos.flatMap((r) => r.ci);
  const gates = e.repos.flatMap((r) => r.ciGates);
  const iac = new Set(e.repos.flatMap((r) => r.iac));
  const specs = e.repos.flatMap((r) => r.specs);
  const tests = e.repos.reduce((n, r) => n + r.tests.files, 0);
  const withIds = e.repos.reduce((n, r) => n + r.tests.withTestIds, 0);
  const uiFiles = e.repos.reduce((n, r) => n + (r.tests.uiFiles ?? r.tests.files), 0);
  const runs = e.history.slice(-20);
  const executions = runs.reduce(
    (n, r) => n + (r.counts?.passed ?? 0) + (r.counts?.failed ?? 0) + (r.counts?.flaky ?? 0),
    0,
  );
  const flakyRate = executions
    ? (100 * runs.reduce((n, r) => n + (r.counts?.flaky ?? 0), 0)) / executions
    : undefined;
  const modules = new Set(e.modules);
  const d = [];
  const add = (name, score, evidence, target, route = [], question) =>
    d.push({
      name,
      score,
      evidence,
      target,
      route: score !== null && score >= target ? [] : route,
      question,
    });

  add(
    'Coverage by type and level',
    branches.size >= 8 ? 5 : branches.size >= 5 ? 4 : branches.size >= 3 ? 3 : branches.size >= 1 ? 2 : 1,
    `${tests} test files; tools in ${branches.size} QA/QE capability branches (${[...branches].slice(0, 8).join(', ') || 'none'})`,
    4,
    [
      step(
        'Select capabilities by risk in the profile (npx keystone client new) and generate the missing levels and lenses',
        'M',
      ),
    ],
  );
  add(
    'Stability',
    flakyRate === undefined
      ? null
      : flakyRate <= 1
        ? 5
        : flakyRate <= 3
          ? 4
          : flakyRate <= 5
            ? 3
            : flakyRate <= 10
              ? 2
              : 1,
    flakyRate === undefined
      ? 'no run history to read'
      : `flaky ${flakyRate.toFixed(1)}% of ${executions} executions over ${runs.length} runs`,
    4,
    [
      step(
        'Quarantine flaky cases with a linked issue and fix within two weeks (@quarantine, npx keystone flaky)',
        'M',
      ),
    ],
    'How often do suites fail for reasons other than a defect?',
  );
  add(
    'Duplication',
    tools.has('Keystone') ? 4 : null,
    tools.has('Keystone')
      ? 'one set of cases runs as many suites through tags and run policy'
      : 'not visible from files',
    4,
    [
      step(
        'Move to one case, many suites: tags and run policy instead of copies (docs/test-architecture.md)',
        'L',
      ),
    ],
    'Are the same tests copied into several suites?',
  );
  add(
    'Run cost',
    e.runPolicy ? 4 : gates.length ? 2 : 1,
    e.runPolicy
      ? 'run policy selects cases per trigger (affected-only early, full at gates)'
      : gates.length
        ? 'full suites on every pipeline'
        : 'no automated runs found',
    4,
    [
      step(
        'Adopt the run policy: affected @smoke/@sanity on PRs, full regression at the gate (npm run ks -- run --trigger pr)',
        'S',
      ),
    ],
  );
  add(
    'CI integration',
    !ci.length ? 1 : gates.length && e.gate ? 5 : gates.length ? 3 : 2,
    !ci.length
      ? 'no pipeline files'
      : `${[...new Set(ci)].join(', ')}; ${gates.length} pipeline(s) run tests${e.gate ? ' with a release gate' : ''}`,
    4,
    [
      step(
        'Run the generated CI gate on every PR and the release gate before promotion (npx keystone gate)',
        'S',
      ),
    ],
  );
  add(
    'Test data',
    modules.has('data') ? (e.piiCheck ? 5 : 4) : tools.has('Testcontainers') ? 3 : 2,
    modules.has('data')
      ? 'data module: factories and per-test cleanup'
      : 'no test data module or factories found',
    4,
    [step('Enable the data module: factories, no personal data, cleanup per test (npx keystone pii)', 'M')],
  );
  add(
    'Environments',
    iac.has('Compose') || iac.has('Kubernetes') ? (e.environments >= 2 ? 5 : 4) : e.environments >= 2 ? 3 : 2,
    `${e.environments} environment(s) configured; ${[...iac].join(', ') || 'no infrastructure files'}${e.services.length ? `; services: ${e.services.slice(0, 6).join(', ')}` : ''}`,
    4,
    [
      step(
        'Describe systems under test in compose/sut.yaml with probes; reproducible environments per run (npm run sut:up)',
        'M',
      ),
    ],
  );
  add(
    'Testability',
    !uiFiles ? null : withIds / uiFiles >= 0.5 ? 4 : withIds ? 3 : 2,
    uiFiles
      ? `${withIds} of ${uiFiles} tests and UI objects locate by test id, role, label or accessibility id`
      : 'no tests to read',
    4,
    [
      step(
        'Agree the test-id contract with developers (docs/locator-strategy.md); npx keystone locators reports progress',
        'M',
      ),
    ],
    'Do the applications expose test ids and logs?',
  );
  add(
    'Contracts',
    !specs.length ? 1 : modules.has('api-layers') ? 5 : 3,
    specs.length
      ? `${specs.length} API spec(s)${modules.has('api-layers') ? ', enforced by the API layers L0–L3' : ''}`
      : 'no OpenAPI or Swagger specs found',
    4,
    [
      step(
        specs.length
          ? 'Enforce the specs: API layers L0–L3 generated from them (api-layers module)'
          : 'Publish an OpenAPI spec per service; then generate the API layers',
        specs.length ? 'S' : 'L',
      ),
    ],
  );
  add(
    'Team skills',
    null,
    'not visible from files',
    4,
    [step('Pair on the first domains; handover kit and onboarding guide', 'M')],
    'Who writes and maintains automation today?',
  );
  add(
    'AI policy',
    e.aiPolicy === undefined ? 1 : e.aiPolicy ? 5 : 4,
    e.aiPolicy === undefined
      ? 'no AI policy recorded'
      : e.aiPolicy
        ? 'supervised AI adapter enabled: read-only, budgeted, audited'
        : 'decided: no AI in the pipeline',
    4,
    [
      step(
        'Decide the AI policy in the profile (constraints.aiEnabled); supervised adapter only on opt-in',
        'S',
      ),
    ],
  );
  return d;
}

/** Integrations a client framework needs, and the steps to connect each one that is missing. */
export function integrationGaps(enabled) {
  const need = [
    [
      'tracker',
      'Tracker (tickets and defects)',
      'enable a tracker adapter in client.config.ts (adapters: { jira | github-issues | gitlab | gitea-issues | azure-boards | linear | redmine }) and set its token in the secrets chain',
    ],
    [
      'secrets',
      'Secrets',
      'choose a secrets adapter (vault, Infisical, Bitwarden, 1Password, cloud key vaults, macOS Keychain) and run npx keystone env to sync CI secrets',
    ],
    [
      'ci',
      'CI gate',
      'commit the generated pipeline (.github/workflows/keystone.yml or the template for your CI) and run npx keystone gate before promotion',
    ],
    [
      'notifications',
      'Notifications',
      'enable mattermost, ntfy, slack, teams or a webhook adapter so failed runs reach people',
    ],
    [
      'testManagement',
      'Test management',
      'mirror results to Kiwi TCMS, TestLink, Qase, Xray, TestRail or Azure Test Plans if the team keeps cases there',
    ],
    [
      'observability',
      'Observability',
      "export runs and deployments to the team's observability platform (OpenTelemetry, Grafana, New Relic, Datadog)",
    ],
  ];
  return need.filter(([key]) => !enabled[key]).map(([key, name, steps]) => ({ key, name, steps }));
}

/** Totals for the route: effort in days and the order of steps (largest gaps first). */
export function route(dimensions) {
  const steps = dimensions
    .filter((d) => d.route.length)
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0))
    .flatMap((d) => d.route.map((s) => ({ dimension: d.name, ...s })));
  return { steps, days: steps.reduce((n, s) => n + s.days, 0) };
}
