/**
 * Guided client setup (#487): the questions that build a client profile, their defaults, how each
 * answer is checked, and the profile they make. Pure and deterministic (ADR 0011): the same
 * answers always make the same profile; scripts/client-new.mjs asks them in a terminal or reads
 * them from a file.
 */
import { APPROACHES, CHARACTERISTICS, LIFECYCLES, OPERATING_MODELS } from './plan.mjs';
import { FACTS, SECRET_KEYS, TRACKERS } from './profile.mjs';

const KEBAB = /^[a-z][a-z0-9-]*$/;
const list = (v) =>
  String(v ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
const oneOf = (options) => (v) => (options.includes(v) ? null : `one of: ${options.join(', ')}`);
const kebab = (v) => (KEBAB.test(v) ? null : 'lower-case letters, digits and dashes, starting with a letter');
const kebabList = (v) =>
  list(v).length && list(v).every((x) => KEBAB.test(x)) ? null : 'a comma-separated list of lower-case names';
const subset = (options) => (v) => {
  const bad = list(v).filter((x) => !options.includes(x));
  return bad.length ? `unknown: ${bad.join(', ')} (choose from ${options.join(', ')})` : null;
};

/** Capabilities a client gets by default from its facts and systems, built ones only. */
export function suggestedWants(facts, systems, catalogue) {
  const built = new Set(catalogue.filter((c) => c.status === 'built').map((c) => c.key));
  const kinds = new Set(systems.map((s) => s.kind));
  const wants = [];
  const add = (key, when) => when && built.has(key) && !wants.includes(key) && wants.push(key);
  add('web-functional', kinds.has('web'));
  add('api-functional', kinds.has('api'));
  add(
    'api-layers',
    systems.some((s) => s.openapi),
  );
  add('mobile', kinds.has('mobile'));
  add('performance', facts.includes('performance-critical'));
  add('render', facts.includes('performance-critical') && kinds.has('web'));
  add(
    'accessibility',
    facts.includes('accessibility-required') || (kinds.has('web') && facts.includes('regulated')),
  );
  add(
    'security',
    facts.includes('personal-data') || facts.includes('payments') || facts.includes('health-data'),
  );
  add('compatibility', kinds.has('web'));
  return wants;
}

/** Facts that follow from the systems, so the client only adds what cannot be seen. */
export function inferredFacts(systems) {
  const kinds = new Set(systems.map((s) => s.kind));
  return [
    ...(kinds.has('web') ? ['ui'] : []),
    ...(kinds.has('api') ? ['api'] : []),
    ...(systems.some((s) => s.openapi) ? ['openapi'] : []),
    ...(kinds.has('mobile') ? ['mobile'] : []),
    ...(kinds.has('events') ? ['events'] : []),
  ];
}

/**
 * Ask everything through `ask(question)` → answer string. A question has id, text, default and a
 * check returning an error message or null; `ask` is a terminal prompt or a lookup in an answers
 * file. `from` is an existing profile whose values become the defaults (re-run to edit).
 */
export async function guide(ask, { catalogue, from = {} }) {
  const answer = async (id, text, fallback, check = () => null) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const raw = String((await ask({ id, text, default: fallback })) ?? '').trim();
      const value = raw === '' ? String(fallback ?? '') : raw;
      const problem = check(value);
      if (!problem) return value;
      if (attempt === 4) throw new Error(`${id}: ${problem}`);
      await ask({ id, text: `${text} — ${problem}`, default: fallback, retry: true });
    }
    return '';
  };
  const client = await answer('client', 'Client name (short, lower case)', from.client, kebab);
  const summary = await answer(
    'summary',
    'One sentence: the products, what is critical, what data they handle',
    from.summary,
    (v) => (v.length >= 10 ? null : 'at least ten characters'),
  );
  const environments = list(
    await answer(
      'environments',
      'Environments, in promotion order',
      (from.environments ?? ['dev', 'qa', 'stage']).join(', '),
      kebabList,
    ),
  );

  const systems = [];
  const fromSystems = from.systems ?? [];
  const systemNames = list(
    await answer(
      'systems',
      'Systems under test (names, comma-separated)',
      fromSystems.map((s) => s.name).join(', '),
      kebabList,
    ),
  );
  for (const name of systemNames) {
    const known = fromSystems.find((s) => s.name === name) ?? {};
    const kind = await answer(
      `systems.${name}.kind`,
      `${name}: kind (web, api, mobile, events)`,
      known.kind ?? 'web',
      oneOf(['web', 'api', 'mobile', 'events']),
    );
    const urls = {};
    if (kind !== 'mobile')
      for (const env of environments) {
        const url = await answer(
          `systems.${name}.urls.${env}`,
          `${name}: base URL in ${env} (blank to skip)`,
          known.urls?.[env] ?? '',
          (v) => (v === '' || /^https?:\/\/\S+$/.test(v) ? null : 'an http(s) URL or blank'),
        );
        if (url) urls[env] = url;
      }
    const openapi =
      kind === 'api'
        ? await answer(
            `systems.${name}.openapi`,
            `${name}: OpenAPI or Swagger spec URL or path (blank if none)`,
            known.openapi ?? '',
          )
        : '';
    systems.push({ name, kind, urls, ...(openapi ? { openapi } : {}) });
  }

  const domains = [];
  const fromDomains = from.domains ?? [];
  const domainNames = list(
    await answer(
      'domains',
      'Business domains (names, comma-separated)',
      fromDomains.map((d) => d.name).join(', ') || 'core',
      kebabList,
    ),
  );
  for (const name of domainNames) {
    const known = fromDomains.find((d) => d.name === name) ?? {};
    const risk = await answer(
      `domains.${name}.risk`,
      `${name}: risk (high, medium, low)`,
      known.risk ?? 'medium',
      oneOf(['high', 'medium', 'low']),
    );
    const onSystems = list(
      await answer(
        `domains.${name}.systems`,
        `${name}: systems it runs on`,
        (known.systems ?? systemNames).join(', '),
        subset(systemNames),
      ),
    );
    const journeys = (
      await answer(
        `domains.${name}.journeys`,
        `${name}: key journeys (separate with ;)`,
        (known.journeys ?? []).join('; '),
      )
    )
      .split(';')
      .map((j) => j.trim())
      .filter((j) => j.length >= 3);
    domains.push({ name, risk, systems: onSystems, journeys });
  }

  const seen = inferredFacts(systems);
  const extra = list(
    await answer(
      'facts',
      `Facts beyond ${seen.join(', ') || 'the systems'} (${FACTS.filter((f) => !seen.includes(f)).join(', ')})`,
      (from.facts ?? []).filter((f) => !seen.includes(f)).join(', '),
      subset(FACTS),
    ),
  );
  // Inferred facts guide the suggestions; the profile keeps only what the client stated.
  const facts = [...new Set(extra)];
  const known = [...new Set([...seen, ...extra])];

  const capabilityKeys = catalogue.map((c) => c.key);
  const wants = list(
    await answer(
      'wants',
      'Capabilities (suggested from your systems and facts)',
      (from.wants ?? suggestedWants(known, systems, catalogue)).join(', '),
      (v) => (list(v).length ? subset(capabilityKeys)(v) : 'at least one capability'),
    ),
  );
  const c = from.constraints ?? {};
  const constraints = {
    existingTools: list(
      await answer(
        'existingTools',
        'Tools you already use (kept and raised to parity, ADR 0019)',
        (c.existingTools ?? []).join(', '),
      ),
    ),
    tools: {},
    tracker: 'none',
    ci: await answer(
      'ci',
      'CI system',
      c.ci ?? 'github-actions',
      oneOf(['github-actions', 'gitea', 'forgejo', 'azure-devops', 'gitlab', 'jenkins', 'bitbucket', 'none']),
    ),
    aiEnabled:
      (await answer(
        'aiEnabled',
        'Enable the supervised AI adapter (yes/no)',
        c.aiEnabled ? 'yes' : 'no',
        oneOf(['yes', 'no']),
      )) === 'yes',
    deviceCloud: await answer(
      'deviceCloud',
      'Device cloud',
      c.deviceCloud ?? 'none',
      oneOf(['none', 'browserstack', 'saucelabs', 'lambdatest']),
    ),
    notifications: await answer(
      'notifications',
      'Notifications',
      c.notifications ?? 'none',
      oneOf(['none', 'mattermost', 'ntfy', 'webhook', 'slack', 'teams']),
    ),
    testManagement: await answer(
      'testManagement',
      'Test management',
      c.testManagement ?? 'none',
      oneOf(['none', 'kiwi-tcms', 'testlink', 'qase', 'xray', 'testrail', 'azure-test-plans']),
    ),
    secrets: await answer('secrets', 'Secrets', c.secrets ?? 'env', oneOf(SECRET_KEYS)),
  };
  // A tool per capability (GEN-2, ADR 0019): Keystone's open-source default or a peer the client runs.
  for (const key of wants) {
    const cap = catalogue.find((x) => x.key === key);
    if (!cap?.alternatives?.length) continue;
    const options = [toolKey(cap.defaultTool), ...cap.alternatives.map((a) => a.tool)];
    const kept = cap.alternatives.find((a) => constraints.existingTools.includes(a.tool))?.tool;
    const tool = await answer(
      `tools.${key}`,
      `${cap.name}: tool (${options.join(', ')})`,
      c.tools?.[key] ?? kept ?? options[0],
      oneOf(options),
    );
    // Recorded only when it differs from what the generator picks anyway (kept peer, else default).
    if (tool !== (kept ?? options[0])) constraints.tools[key] = tool;
  }
  constraints.tracker = await answer(
    'tracker',
    'Tracker for tickets and defects',
    c.tracker ?? 'none',
    oneOf(TRACKERS),
  );
  const cadence = await answer(
    'cadence',
    'Release cadence',
    from.cadence ?? 'weekly',
    oneOf(['continuous', 'daily', 'weekly', 'monthly']),
  );
  const plan = await guidePlan(answer, { from: from.plan, domains, systems, wants, facts: known });
  return { client, summary, facts, environments, systems, domains, wants, constraints, cadence, plan };
}

/** Catalogue default tool name as a key: 'k6 (ADR 0012)' → 'k6'. */
const toolKey = (name) => name.replace(/\s*\(.*\)$/, '').trim();

const WHY = {
  'risk-based': 'Test depth follows the risk of each domain: high-risk journeys get every level.',
  'requirements-based': 'Every story carries acceptance criteria traced to cases and evidence.',
  exploratory: 'Chartered sessions each sprint on new and changed journeys.',
  'regression-averse': 'Automated regression on every change protects what already works.',
  'model-based': 'Cases come from state and decision models of the critical flows.',
  methodical: 'Checklists from the standards and past defects guide each test level.',
  'process-compliant': 'The regulated process prescribes the test activities and their evidence.',
  consultative: 'Business experts decide what is tested and how deep.',
};
const LIKELIHOOD = { high: 3, medium: 2, low: 1 };
const IMPACT = { high: 5, medium: 3, low: 2 };
const TARGETS = {
  'escaped-defects': 'no critical per release',
  'requirement-coverage': '100% of must requirements',
  'defect-detection-percentage': '90% or better',
  'flaky-rate': '2% or less',
  'change-failure-rate': 'trending down per quarter',
  'perf-budget-compliance': '100% of critical journeys',
};
const semi = (v) =>
  String(v ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * The test plan (GEN-2, #381): lifecycle, operating model, approaches, roles, risks per domain, entry
 * and exit criteria, quality characteristics, platforms, KPIs and estimation — each with a default
 * from the profile, so a client who accepts every default has a plan the rules can check. An
 * existing plan is kept unless the client chooses to answer again.
 */
async function guidePlan(answer, { from, domains, systems, wants, facts }) {
  if (
    from &&
    (await answer('plan.keep', 'Keep the existing test plan (yes/no)', 'yes', oneOf(['yes', 'no']))) === 'yes'
  )
    return from;
  const kinds = new Set(systems.map((s) => s.kind));
  const lifecycle = await answer('plan.lifecycle', 'Delivery lifecycle', 'scrum', oneOf(LIFECYCLES));
  const operatingModel = await answer(
    'plan.operatingModel',
    'QA operating model',
    'embedded',
    oneOf(OPERATING_MODELS),
  );
  const approaches = [];
  for (const name of list(
    await answer(
      'plan.approaches',
      'Test approaches',
      [
        'risk-based',
        'requirements-based',
        'exploratory',
        ...(facts.includes('regulated') ? ['process-compliant'] : []),
      ].join(', '),
      subset(APPROACHES),
    ),
  ))
    approaches.push({
      name,
      why: await answer(`plan.approaches.${name}.why`, `${name}: why`, WHY[name], (v) =>
        v.length >= 10 ? null : 'at least ten characters',
      ),
    });
  const roles = {
    strategy: await answer('plan.roles.strategy', 'Who owns the test strategy', 'QA lead'),
    triage: await answer('plan.roles.triage', 'Who sets defect priority', 'Product owner with QA lead'),
    acceptance: list(
      await answer('plan.roles.acceptance', 'Who accepts releases (comma-separated)', 'Product owner'),
    ),
  };
  const risks = [];
  for (const d of domains) {
    const fallback =
      d.risk === 'high' ? `${d.journeys[0] ?? d.name} fails or gives wrong results and users are harmed` : '';
    const stated = semi(
      await answer(
        `plan.risks.${d.name}`,
        `${d.name}: product risks (separate with ;${d.risk === 'high' ? '' : ', blank for none'})`,
        fallback,
        (v) =>
          d.risk === 'high' && !semi(v).length
            ? 'a high-risk domain needs at least one risk'
            : semi(v).every((r) => r.length >= 10)
              ? null
              : 'each risk at least ten characters',
      ),
    );
    stated.forEach((risk, i) =>
      risks.push({
        id: `${d.name}-risk-${i + 1}`,
        domain: d.name,
        risk,
        likelihood: LIKELIHOOD[d.risk],
        impact: IMPACT[d.risk],
        owner: roles.strategy,
        mitigation: `Cases at every level on ${d.name}, tagged @risk, run ${d.risk === 'high' ? 'on every merge' : 'in regression'}.`,
      }),
    );
  }
  const entryCriteria = semi(
    await answer(
      'plan.entryCriteria',
      'Entry criteria (separate with ;)',
      'Build deployed to the test environment and smoke passing; Test data seeded for the run',
    ),
  );
  const exitDefault = [
    'requirement-coverage=100% of must requirements passing',
    'open-defects-by-severity=no critical or high without an accepted risk',
    ...(wants.includes('performance') ? ['perf-budget-compliance=100% of critical journeys'] : []),
  ].join('; ');
  const exitCriteria = semi(
    await answer('plan.exitCriteria', 'Exit criteria as kpi=target (separate with ;)', exitDefault),
  ).map((e) => {
    const [kpi, ...target] = e.split('=');
    return { kpi: kpi.trim(), target: target.join('=').trim() };
  });
  const inScope = {
    'functional-suitability': 'All must requirements verified at their risk depth',
    'performance-efficiency': wants.includes('performance')
      ? 'Critical journeys within their p95 budgets'
      : null,
    compatibility:
      kinds.has('web') || kinds.has('mobile') ? 'Browsers and devices covering 95% of sessions' : null,
    'interaction-capability': wants.includes('accessibility') ? 'WCAG 2.2 AA on every journey' : null,
    reliability: 'Key journeys degrade gracefully when a dependency fails',
    security: wants.includes('security') ? 'No high or critical findings; OWASP Top 10 covered' : null,
    maintainability: null,
    flexibility: null,
    safety:
      facts.includes('safety-critical') || facts.includes('medical-device')
        ? 'Hazards traced to cases at their integrity level'
        : null,
  };
  const characteristics = {};
  for (const c of CHARACTERISTICS) {
    const value = await answer(
      `plan.characteristics.${c}`,
      `${c}: "in: <target>" or "out: <reason>"`,
      inScope[c] ? `in: ${inScope[c]}` : 'out: Not in scope for this client; owned by its engineering teams.',
      (v) =>
        /^(in: .{3,}|out: .{10,})$/.test(v)
          ? null
          : '"in: <target>" or "out: <reason of ten characters or more>"',
    );
    const [scope, ...rest] = value.split(': ');
    characteristics[c] =
      scope === 'in' ? { scope: 'in', target: rest.join(': ') } : { scope: 'out', reason: rest.join(': ') };
  }
  const platforms = list(
    await answer(
      'plan.platforms',
      'Supported platforms (comma-separated)',
      [
        ...(kinds.has('web') ? ['Chrome', 'Safari', 'Edge', 'Firefox'] : []),
        ...(kinds.has('mobile') ? ['Android', 'iOS'] : []),
        ...(kinds.has('api') && !kinds.has('web') && !kinds.has('mobile') ? ['API clients'] : []),
      ].join(', '),
    ),
  ).map((name) => ({ name }));
  const kpis = list(
    await answer(
      'plan.kpis',
      'KPIs to track (comma-separated)',
      [
        'escaped-defects',
        'requirement-coverage',
        'defect-detection-percentage',
        'flaky-rate',
        ...(facts.includes('frequent-releases') ? ['change-failure-rate'] : []),
      ].join(', '),
    ),
  ).map((id) => ({ id, target: TARGETS[id] ?? 'agreed per release', owner: roles.strategy }));
  const estimation = {
    methods: semi(
      await answer(
        'plan.estimation.methods',
        'Estimation methods (separate with ;)',
        'team estimate per story; throughput forecast from recent sprints',
      ),
    ),
    assumptions: await answer(
      'plan.estimation.assumptions',
      'Estimation assumptions',
      'Stable team and a test environment available every day.',
    ),
  };
  const integrity =
    facts.includes('regulated') || facts.includes('safety-critical') || facts.includes('medical-device')
      ? {
          standard: await answer('plan.integrity.standard', 'Integrity standard', 'IEEE 1012'),
          level: await answer('plan.integrity.level', 'Integrity level or safety class', '3'),
        }
      : undefined;
  return {
    lifecycle,
    operatingModel,
    approaches,
    risks,
    entryCriteria,
    exitCriteria,
    characteristics,
    platforms,
    ...(integrity ? { integrity } : {}),
    roles,
    kpis,
    estimation,
  };
}
