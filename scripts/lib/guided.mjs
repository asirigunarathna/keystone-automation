/**
 * Guided client setup (#487): the questions that build a client profile, their defaults, how each
 * answer is checked, and the profile they make. Pure and deterministic (ADR 0011): the same
 * answers always make the same profile; scripts/client-new.mjs asks them in a terminal or reads
 * them from a file.
 */
import { FACTS, SECRET_KEYS } from './profile.mjs';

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
  const cadence = await answer(
    'cadence',
    'Release cadence',
    from.cadence ?? 'weekly',
    oneOf(['continuous', 'daily', 'weekly', 'monthly']),
  );
  return {
    client,
    summary,
    facts,
    environments,
    systems,
    domains,
    wants,
    constraints,
    cadence,
    ...(from.plan ? { plan: from.plan } : {}),
  };
}
