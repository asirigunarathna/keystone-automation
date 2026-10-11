/**
 * Keystone insights (#530, #542): live, interactive dashboards over a Postgres store of quality
 * data — Keystone 360 for the IP and a portfolio view per client (Acme: the forge products) — in
 * Metabase, provisioned from code. Local only, deterministic loading (ADR 0011).
 *
 *   npm run insights -- up                                  start Postgres and Metabase (compose/insights.yaml)
 *   npm run insights -- load [--client acme --repo <path>]  load Keystone data, and a client framework's runs
 *   npm run insights -- provision                           create the dashboards (idempotent)
 *   npm run insights -- down                                stop; data stays in the volume
 *
 * Passwords live in the macOS Keychain (keystone-insights-db, keystone-insights-admin), made on
 * first use and never printed. Runs accumulate by id, so history grows with every load; snapshot
 * tables (cards, requirements, tools, defects) are replaced on each load.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { tool } from './lib/bin.mjs';
import { insert, lit, productOf } from './lib/insights-data.mjs';

const root = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const [command] = argv;
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const COMPOSE = ['compose', '-f', path.join(root, 'compose/insights.yaml')];
const METABASE = 'http://127.0.0.1:3030';
const ADMIN = 'owner@keystone.local';
const repoSlug = 'asirigunarathna/keystone-automation';

const run = (cmd, args, options = {}) =>
  execFileSync(tool(cmd), args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');

/** A Keychain password, made on first use; never printed. */
function secret(service) {
  try {
    return run('security', ['find-generic-password', '-s', service, '-a', 'keystone', '-w'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    const value = randomBytes(18).toString('hex');
    run('security', ['add-generic-password', '-U', '-s', service, '-a', 'keystone', '-w', value]);
    return value;
  }
}
const dbEnv = () => ({ ...process.env, INSIGHTS_DB_PASSWORD: secret('keystone-insights-db') });

// ---- SQL helpers ----------------------------------------------------------------------------

const psql = (sql) =>
  run(
    'docker',
    [
      ...COMPOSE,
      'exec',
      '-T',
      'insights-db',
      'psql',
      '-q',
      '-U',
      'keystone',
      '-d',
      'insights',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    {
      input: sql,
      env: dbEnv(),
    },
  );

const SCHEMA = `
SET client_min_messages = warning;
CREATE SCHEMA IF NOT EXISTS keystone;
CREATE SCHEMA IF NOT EXISTS quality;
CREATE TABLE IF NOT EXISTS keystone.releases (tag text PRIMARY KEY, released_at timestamptz);
CREATE TABLE IF NOT EXISTS keystone.pull_requests (number int PRIMARY KEY, title text, kind text, created_at timestamptz, merged_at timestamptz, lead_hours numeric);
CREATE TABLE IF NOT EXISTS keystone.ci_runs (id bigint PRIMARY KEY, created_at timestamptz, conclusion text, duration_minutes numeric, branch text, event text);
CREATE TABLE IF NOT EXISTS keystone.cards (number int PRIMARY KEY, title text, status text, milestone text, track text, type text);
CREATE TABLE IF NOT EXISTS keystone.requirements (id text PRIMARY KEY, area text, statement text, status text, proven boolean);
CREATE TABLE IF NOT EXISTS keystone.tools (branch text, branch_group text, tool text, licence text, parity_level text, status text);
CREATE TABLE IF NOT EXISTS keystone.documents (document text, version text, released_on date, change text, PRIMARY KEY (document, version));
CREATE TABLE IF NOT EXISTS keystone.snapshots (taken_at timestamptz PRIMARY KEY, tests_total int, tests_failed int, claims_proven int, claims_total int, sonar_issues int);
CREATE TABLE IF NOT EXISTS quality.runs (run_id text PRIMARY KEY, client text, env text, trigger text, started_at timestamptz, status text, duration_minutes numeric, passed int, failed int, flaky int, skipped int, source text);
CREATE TABLE IF NOT EXISTS quality.case_results (run_id text, client text, product text, project text, domain text, layer text, title text, status text, expected_failure boolean, duration_seconds numeric, retries int, requirement text, bug text, failure text);
ALTER TABLE quality.case_results ADD COLUMN IF NOT EXISTS outcome text;
CREATE TABLE IF NOT EXISTS quality.metrics (run_id text, client text, product text, case_title text, name text, value numeric, unit text, budget_max numeric, over_budget boolean);
CREATE TABLE IF NOT EXISTS quality.defects (client text, id text, title text, product text, state text, severity text, found_in text, opened date, closed date, verdict text, ticket text, ticket_url text, PRIMARY KEY (client, id));
`;

// ---- Keystone (the IP) --------------------------------------------------------------------

const gh = (route) => JSON.parse(run('gh', ['api', route], { stdio: ['ignore', 'pipe', 'ignore'] }));
const safe = (fn, fallback) => {
  try {
    return fn();
  } catch (e) {
    console.warn(`insights: ${String(e.message).split('\n')[0]}`);
    return fallback;
  }
};

function keystoneSql() {
  const releases = run('git', ['tag', '-l', 'v*', '--format=%(refname:short) %(creatordate:iso-strict)'])
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [tag, at] = l.split(' ');
      return { tag, released_at: at };
    });
  const pulls = safe(
    () => gh(`repos/${repoSlug}/pulls?state=closed&per_page=100&sort=updated&direction=desc`),
    [],
  )
    .filter((p) => p.merged_at)
    .map((p) => ({
      number: p.number,
      title: p.title,
      kind: /^(\w+)/.exec(p.title)?.[1]?.toLowerCase() ?? 'other',
      created_at: p.created_at,
      merged_at: p.merged_at,
      lead_hours: Math.round(((new Date(p.merged_at) - new Date(p.created_at)) / 36e5) * 10) / 10,
    }));
  const ci = safe(() => gh(`repos/${repoSlug}/actions/workflows/ci.yml/runs?per_page=100`).workflow_runs, [])
    .filter((r) => r.status === 'completed')
    .map((r) => ({
      id: r.id,
      created_at: r.created_at,
      conclusion: r.conclusion,
      duration_minutes: Math.round(((new Date(r.updated_at) - new Date(r.created_at)) / 6e4) * 10) / 10,
      branch: r.head_branch,
      event: r.event,
    }));
  // Cards from the roadmap (npm run roadmap): one table per milestone.
  const cards = [];
  let milestone = '';
  for (const line of read(path.join(root, 'docs/roadmap.md')).split('\n')) {
    if (line.startsWith('## '))
      milestone = line
        .slice(3)
        .replace(/ — .*$/, '')
        .trim();
    const m =
      /^\| \[#(\d{1,6})\]\([^)]{1,200}\) \| ([^|]{1,40}) \| ([^|]{0,400}) \| ([^|]{0,80}) \| ([^|]{0,40}) \|$/.exec(
        line,
      );
    if (m && milestone !== 'Now' && !cards.some((c) => c.number === Number(m[1])))
      cards.push({
        number: Number(m[1]),
        title: m[3].replace(/ 🟧 proposed$/, '').trim(),
        status: m[2].trim(),
        milestone,
        track: m[5].trim(),
        type: m[4].trim(),
      });
  }
  const srs = read(path.join(root, 'docs/product/srs.md'));
  const proof = read(path.join(root, 'reports/srs-status.md'));
  const requirements = srs
    .split('\n')
    .map((l) => l.split('|').map((c) => c.trim()))
    .filter((c) => /^[A-Z]{3}-\d+$/.test(c[1] ?? ''))
    .map((c) => ({
      id: c[1],
      area: c[1].split('-')[0],
      statement: c[2],
      status: c[3].split(' ')[0],
      proven: new RegExp(`\\| ${c[1]} \\|[^|]*\\| proven`).test(proof),
    }));
  const landscape = JSON.parse(read(path.join(root, 'catalogue/landscape.json')));
  const tools = landscape.branches.flatMap((b) =>
    b.tools.map((t) => ({
      branch: b.name,
      branch_group: landscape.groups.find((g) => g.key === b.group)?.name ?? b.group,
      tool: t.name,
      licence: t.licence,
      parity_level: t.level ?? 'P0',
      status: t.status ?? (t.level ? 'built' : 'catalogued'),
    })),
  );
  const docs = (file, document) =>
    safe(() => JSON.parse(read(path.join(root, file))).versions, []).map((v) => ({
      document,
      version: v.version,
      released_on: v.date,
      change: v.change,
    }));
  const junit = read(path.join(root, 'reports/junit.xml'));
  const sum = (attr) =>
    [...junit.matchAll(new RegExp(`<testsuite\\s[^>]{0,2000}\\s${attr}="(\\d{1,6})"`, 'g'))].reduce(
      (n, m) => n + Number(m[1]),
      0,
    );
  const claimed = requirements.filter((r) => ['Built', 'Partial'].includes(r.status));
  return [
    'TRUNCATE keystone.cards, keystone.requirements, keystone.tools;\n',
    insert('keystone.releases', releases, ' ON CONFLICT (tag) DO NOTHING'),
    insert('keystone.pull_requests', pulls, ' ON CONFLICT (number) DO NOTHING'),
    insert('keystone.ci_runs', ci, ' ON CONFLICT (id) DO NOTHING'),
    insert('keystone.cards', cards),
    insert('keystone.requirements', requirements),
    insert('keystone.tools', tools),
    insert(
      'keystone.documents',
      [
        ...docs('docs/product/versions/index.json', 'product book'),
        ...docs('docs/marketing/versions/index.json', 'sales brochure'),
      ],
      ' ON CONFLICT DO NOTHING',
    ),
    insert('keystone.snapshots', [
      {
        taken_at: new Date().toISOString(),
        tests_total: sum('tests'),
        tests_failed: sum('failures') + sum('errors'),
        claims_proven: claimed.filter((r) => r.proven).length,
        claims_total: claimed.length,
        sonar_issues: null,
      },
    ]),
  ].join('');
}

// ---- a client framework (its runs, cases, metrics, defects) ---------------------------------

function clientSql(client, repo) {
  const reports = path.join(repo, 'reports');
  const systems = JSON.parse(read(path.join(repo, 'profile.json')) || '{"systems":[]}').systems;
  const history = read(path.join(reports, 'history.jsonl'))
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .filter((h) => h.client === client)
    .map((h) => ({
      run_id: `${client}-${h.at}`,
      client,
      env: h.env,
      trigger: h.trigger ?? null,
      started_at: h.at,
      status: h.status,
      duration_minutes: Math.round((h.durationMs / 6e4) * 100) / 100,
      passed: h.counts.passed,
      failed: h.counts.failed,
      flaky: h.counts.flaky,
      skipped: h.counts.skipped,
      source: 'history',
    }));
  const latest = JSON.parse(read(path.join(reports, 'keystone-results.json')) || 'null');
  // The defect trace (#485) links cases to defects by @bug tag or known failure.
  const trace = JSON.parse(read(path.join(reports, 'defect-trace.json')) || '{"defects":[]}');
  const defectOf = (title) => trace.defects.find((d) => d.links.some((l) => l.case === title))?.id;

  const cases = [];
  const metrics = [];
  if (latest) {
    for (const suite of latest.suites) {
      const project = suite.id.split(':')[0];
      const product = productOf(project, systems);
      for (const c of suite.cases) {
        const tag = (prefix) => c.tags.find((t) => t.startsWith(prefix))?.slice(prefix.length);
        cases.push({
          run_id: latest.id,
          client,
          product,
          project,
          domain: tag('@domain:') ?? null,
          layer: tag('@layer:') ?? suite.layer ?? null,
          title: c.title,
          status: c.status,
          expected_failure: c.status === 'failed' && Boolean(defectOf(c.title)),
          duration_seconds: Math.round(c.durationMs / 100) / 10,
          retries: c.retries,
          requirement: c.requirements?.[0] ?? null,
          bug: defectOf(c.title) ?? tag('@bug:') ?? null,
          failure: c.error?.message?.split('\n')[0]?.slice(0, 300) ?? null,
          // What a reader needs: a failing case that reproduces a known defect is not a new failure.
          outcome:
            c.status === 'failed' || c.status === 'timedOut'
              ? defectOf(c.title)
                ? 'known defect'
                : 'failed'
              : c.status,
        });
        for (const m of c.metrics ?? [])
          metrics.push({
            run_id: latest.id,
            client,
            product,
            case_title: c.title,
            name: m.name,
            value: m.value,
            unit: m.unit,
            budget_max: m.budget?.max ?? null,
            over_budget: m.budget?.max !== undefined ? m.value > m.budget.max : false,
          });
      }
    }
  }
  const ledger = JSON.parse(read(path.join(repo, 'defects.json')) || '{"defects":[]}').defects;
  const defects = ledger.map((d) => {
    const t = trace.defects.find((x) => x.id === d.id);
    const linked = cases.find((c) => t?.links.some((l) => l.case === c.title));
    return {
      client,
      id: d.id,
      title: d.title,
      product: linked?.product ?? null,
      state: d.state,
      severity: d.severity ?? null,
      found_in: d.foundIn ?? null,
      opened: d.opened,
      closed: d.closed ?? null,
      verdict: t?.verdict ?? 'not traced',
      ticket: d.ticket?.key ?? null,
      ticket_url: d.ticket?.url ?? null,
    };
  });
  const latestRun = latest && {
    run_id: latest.id,
    client,
    env: latest.env,
    trigger: latest.ci?.trigger ?? null,
    started_at: latest.startedAt,
    status: latest.status,
    duration_minutes: Math.round((latest.durationMs / 6e4) * 100) / 100,
    passed: cases.filter((c) => c.status === 'passed').length,
    failed: cases.filter((c) => c.status === 'failed' && !c.expected_failure).length,
    flaky: cases.filter((c) => c.retries > 0 && c.status === 'passed').length,
    skipped: cases.filter((c) => c.status === 'skipped').length,
    source: 'results',
  };
  return [
    insert(
      'quality.runs',
      [...history, ...(latestRun ? [latestRun] : [])],
      ' ON CONFLICT (run_id) DO NOTHING',
    ),
    latest
      ? `DELETE FROM quality.case_results WHERE run_id = ${lit(latest.id)};\nDELETE FROM quality.metrics WHERE run_id = ${lit(latest.id)};\n`
      : '',
    insert('quality.case_results', cases),
    insert('quality.metrics', metrics),
    `DELETE FROM quality.defects WHERE client = ${lit(client)};\n`,
    insert('quality.defects', defects),
  ].join('');
}

// ---- Metabase -------------------------------------------------------------------------------

async function mb(method, route, body, session) {
  const res = await fetch(`${METABASE}/api${route}`, {
    method,
    headers: { 'content-type': 'application/json', ...(session ? { 'x-metabase-session': session } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Metabase ${method} ${route} answered ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : undefined;
}

async function session() {
  const password = secret('keystone-insights-admin');
  const props = await mb('GET', '/session/properties');
  if (props['setup-token'] && !props['has-user-setup'])
    await mb('POST', '/setup', {
      token: props['setup-token'],
      user: {
        email: ADMIN,
        password,
        first_name: 'Keystone',
        last_name: 'Owner',
        site_name: 'Keystone insights',
      },
      prefs: { site_name: 'Keystone insights', allow_tracking: false },
    });
  return (await mb('POST', '/session', { username: ADMIN, password })).id;
}

async function database(s) {
  const { data } = await mb('GET', '/database', undefined, s);
  const found = data.find((d) => d.name === 'Keystone insights');
  if (found) return found.id;
  return (
    await mb(
      'POST',
      '/database',
      {
        engine: 'postgres',
        name: 'Keystone insights',
        details: {
          host: 'insights-db',
          port: 5432,
          dbname: 'insights',
          user: 'keystone',
          password: secret('keystone-insights-db'),
          ssl: false,
        },
      },
      s,
    )
  ).id;
}

async function provision() {
  const { dashboards } = await import('./lib/insights-dashboards.mjs');
  const s = await session();
  const db = await database(s);
  await mb('POST', `/database/${db}/sync_schema`, {}, s);
  // Wait until the tables Metabase needs are known.
  const tablesOf = async () => (await mb('GET', `/database/${db}/metadata`, undefined, s)).tables;
  let tables = await tablesOf();
  for (
    let i = 0;
    i < 30 && tables.filter((t) => ['keystone', 'quality'].includes(t.schema)).length < 13;
    i++
  ) {
    await new Promise((r) => setTimeout(r, 2000));
    tables = await tablesOf();
  }
  const collections = await mb('GET', '/collection', undefined, s);
  let collection = collections.find((c) => c.name === 'Keystone insights' && !c.archived);
  if (!collection)
    collection = await mb('POST', '/collection', { name: 'Keystone insights', color: '#0f766e' }, s);
  // Rebuild: cards and dashboards in the collection are replaced from code each time.
  const items = (await mb('GET', `/collection/${collection.id}/items`, undefined, s)).data;
  for (const item of items) {
    if (item.model === 'card')
      await mb('DELETE', `/card/${item.id}`, undefined, s).catch(() =>
        mb('PUT', `/card/${item.id}`, { archived: true }, s),
      );
  }
  const table = (schema, name) => {
    const t = tables.find((x) => x.schema === schema && x.name === name);
    if (!t) throw new Error(`Metabase does not see ${schema}.${name} yet; run load first`);
    return t;
  };
  const field = (schema, name, column) => {
    const f = table(schema, name).fields.find((x) => x.name === column);
    if (!f) throw new Error(`no column ${schema}.${name}.${column}`);
    return f.id;
  };
  const urls = [];
  for (const dash of dashboards({ table, field, db })) {
    // A dashboard keeps its id (and its links) across rebuilds; only its cards are replaced.
    const existing = items.find((item) => item.model === 'dashboard' && item.name === dash.name);
    const created = existing
      ? await mb(
          'PUT',
          `/dashboard/${existing.id}`,
          { description: dash.description, parameters: dash.parameters ?? [] },
          s,
        )
      : await mb(
          'POST',
          '/dashboard',
          {
            name: dash.name,
            description: dash.description,
            collection_id: collection.id,
            parameters: dash.parameters ?? [],
          },
          s,
        );
    const dashcards = [];
    for (const [i, card] of dash.cards.entries()) {
      const saved = card.text
        ? undefined
        : await mb(
            'POST',
            '/card',
            {
              name: card.name,
              description: card.description ?? null,
              collection_id: collection.id,
              display: card.display,
              dataset_query: { database: db, type: 'query', query: card.query },
              visualization_settings: card.settings ?? {},
            },
            s,
          );
      dashcards.push({
        id: -(i + 1),
        card_id: saved?.id ?? null,
        row: card.row,
        col: card.col,
        size_x: card.w,
        size_y: card.h,
        parameter_mappings: saved
          ? (card.filters ?? []).map(([parameter_id, target]) => ({
              parameter_id,
              card_id: saved.id,
              target: ['dimension', target],
            }))
          : [],
        visualization_settings: card.text
          ? {
              text: card.text,
              virtual_card: {
                display: 'text',
                dataset_query: {},
                archived: false,
                visualization_settings: {},
              },
            }
          : {},
      });
    }
    await mb('PUT', `/dashboard/${created.id}`, { dashcards, parameters: dash.parameters ?? [] }, s);
    urls.push(`${dash.name}: ${METABASE}/dashboard/${created.id}`);
  }
  console.log(urls.join('\n'));
}

// ---- commands -------------------------------------------------------------------------------

if (command === 'up') {
  secret('keystone-insights-admin');
  run('docker', [...COMPOSE, 'up', '-d', '--wait'], { env: dbEnv(), stdio: 'inherit' });
  psql(SCHEMA);
  console.log(
    `insights: Postgres and Metabase up → ${METABASE} (sign in as ${ADMIN}; password in the Keychain item keystone-insights-admin)`,
  );
} else if (command === 'load') {
  psql(SCHEMA);
  psql(keystoneSql());
  const client = opt('client');
  if (client) psql(clientSql(client, path.resolve(opt('repo') ?? path.join(root, 'clients', client))));
  const count = psql(
    "\\pset format unaligned\n\\pset tuples_only on\nSELECT (SELECT count(*) FROM quality.runs) || ' runs, ' || (SELECT count(*) FROM quality.case_results) || ' case results, ' || (SELECT count(*) FROM quality.defects) || ' defects';\n",
  );
  console.log(`insights: Keystone loaded${client ? `; ${client}: ${count.trim()}` : ''}`);
} else if (command === 'provision') {
  await provision();
} else if (command === 'down') {
  run('docker', [...COMPOSE, 'down'], { env: dbEnv(), stdio: 'inherit' });
} else {
  console.error('Usage: npm run insights -- up | load [--client <name> --repo <path>] | provision | down');
  process.exit(1);
}
