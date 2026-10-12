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
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { tool } from './lib/bin.mjs';
import { insert, lit, productOf } from './lib/insights-data.mjs';
import {
  PRODUCT_SET_SCHEMA,
  PRODUCT_SET_TABLES,
  productSet,
  releaseOutlook,
} from './lib/insights-keystone.mjs';
import { readPlan } from './lib/matrices-data.mjs';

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

// Views: the card flow per day and a release forecast from the recent closing rate.
const VIEWS = `
CREATE OR REPLACE VIEW keystone.card_flow AS
WITH days AS (SELECT generate_series(min(created_at)::date, current_date, interval '1 day')::date AS day FROM keystone.issues)
SELECT day,
  (SELECT count(*) FROM keystone.issues i WHERE i.created_at::date = day) AS opened,
  (SELECT count(*) FROM keystone.issues i WHERE i.closed_at::date = day AND i.state_reason = 'completed') AS completed,
  (SELECT count(*) FROM keystone.issues i WHERE i.created_at::date <= day AND (i.closed_at IS NULL OR i.closed_at::date > day)) AS open_cards
FROM days;
CREATE OR REPLACE VIEW keystone.release_forecast AS
WITH r AS (
  SELECT release, count(*) AS cards, count(*) FILTER (WHERE status = 'Done') AS done
  FROM keystone.cards WHERE release ~ '^[0-9]+[.][0-9]+[.][0-9]+$' GROUP BY release),
rate AS (
  SELECT greatest(count(*), 1) / 14.0 AS per_day FROM keystone.issues
  WHERE state_reason = 'completed' AND closed_at > now() - interval '14 days'),
ordered AS (
  SELECT r.*, sum(cards - done) OVER (ORDER BY string_to_array(release, '.')::int[]) AS open_through FROM r)
SELECT release, cards, done, cards - done AS open, round(100.0 * done / cards) AS percent_done,
  round(rate.per_day, 1) AS cards_per_day,
  CASE WHEN cards = done THEN NULL ELSE current_date + ceil(open_through / rate.per_day)::int END AS forecast_date
FROM ordered, rate;
-- Client views: health per product, the pass rate per run, defect age.
CREATE OR REPLACE VIEW quality.product_health AS
SELECT c.client, c.product,
  count(*) AS cases,
  count(*) FILTER (WHERE c.outcome = 'passed') AS passed,
  count(*) FILTER (WHERE c.outcome = 'known defect') AS known_defects,
  count(*) FILTER (WHERE c.outcome = 'failed') AS unexpected_failures,
  count(*) FILTER (WHERE c.retries > 0 AND c.outcome = 'passed') AS flaky,
  round(100.0 * count(*) FILTER (WHERE c.outcome = 'passed') / nullif(count(*) FILTER (WHERE c.outcome <> 'skipped'), 0)) AS pass_percent,
  (SELECT count(*) FROM quality.defects d WHERE d.client = c.client AND d.product = c.product AND d.state NOT IN ('closed', 'rejected', 'confirmed')) AS open_defects,
  (SELECT count(*) FROM quality.metrics m WHERE m.client = c.client AND m.product = c.product AND m.over_budget) AS budget_breaches,
  CASE WHEN count(*) FILTER (WHERE c.outcome = 'failed') > 0 THEN 'Attention: new failures'
       WHEN count(*) FILTER (WHERE c.outcome = 'known defect') > 0 THEN 'Known defects open'
       ELSE 'Healthy' END AS verdict
FROM quality.case_results c GROUP BY c.client, c.product;
CREATE OR REPLACE VIEW quality.run_trend AS
SELECT client, env, started_at, status, passed, failed, flaky, skipped,
  round(100.0 * passed / nullif(passed + failed, 0), 1) AS pass_percent, duration_minutes
FROM quality.runs;
CREATE OR REPLACE VIEW quality.defect_age AS
SELECT client, id, title, product, severity, state, verdict, ticket, ticket_url, opened,
  coalesce(closed, current_date) - opened AS age_days,
  CASE WHEN closed IS NOT NULL THEN 'closed'
       WHEN current_date - opened <= 7 THEN '0-7 days' WHEN current_date - opened <= 30 THEN '8-30 days' ELSE 'over 30 days' END AS age_band
FROM quality.defects;
-- Cockpit: the numbers on the first screen, one row.
CREATE OR REPLACE VIEW keystone.kpi_now AS
SELECT
  (SELECT round(100.0 * count(*) FILTER (WHERE proof = 'Proven by tests') / nullif(count(*) FILTER (WHERE status IN ('Built', 'Partial')), 0)) FROM keystone.requirements) AS proof_percent,
  (SELECT round(100.0 * count(*) FILTER (WHERE status IN ('Built', 'Partial')) / nullif(count(*), 0)) FROM keystone.requirements) AS built_percent,
  (SELECT round(100.0 * count(*) FILTER (WHERE conclusion = 'success') / nullif(count(*) FILTER (WHERE conclusion IN ('success', 'failure')), 0)) FROM keystone.ci_runs WHERE created_at > now() - interval '7 days') AS ci_success_percent,
  (SELECT round(100.0 * count(*) FILTER (WHERE checked_by = 'Automated check') / nullif(count(*), 0)) FROM keystone.rules) AS rules_automated_percent,
  (SELECT round(100.0 * count(*) FILTER (WHERE tools_built > 0) / nullif(count(*), 0)) FROM keystone.branches) AS capability_coverage_percent,
  (SELECT sonar_issues FROM keystone.snapshots ORDER BY taken_at DESC LIMIT 1) AS sonar_issues,
  (SELECT count(*) FROM keystone.issues WHERE state = 'open') AS open_cards,
  (SELECT count(*) FROM keystone.open_pull_requests) AS open_pull_requests,
  (SELECT count(*) FROM quality.defects WHERE state NOT IN ('closed', 'rejected', 'confirmed')) AS client_open_defects,
  (SELECT p85_recent_pace FROM keystone.release_outlook WHERE open > 0 ORDER BY string_to_array(release, '.')::int[] LIMIT 1) AS next_release_p85;
CREATE OR REPLACE VIEW keystone.ci_daily AS
SELECT created_at::date AS day, count(*) AS runs, count(*) FILTER (WHERE conclusion = 'success') AS succeeded,
  round(100.0 * count(*) FILTER (WHERE conclusion = 'success') / nullif(count(*) FILTER (WHERE conclusion IN ('success', 'failure')), 0), 1) AS success_percent
FROM keystone.ci_runs GROUP BY 1;
-- Burn-up: scope (cards created) against cards completed, per day.
CREATE OR REPLACE VIEW keystone.burnup AS
SELECT day,
  (SELECT count(*) FROM keystone.issues i WHERE i.created_at::date <= day AND coalesce(i.state_reason, '') <> 'not_planned') AS scope,
  (SELECT count(*) FROM keystone.issues i WHERE i.closed_at::date <= day AND i.state_reason = 'completed') AS completed
FROM keystone.card_flow;
-- Decisions to make now: rules over the live data (ADR 0011), most urgent first.
CREATE OR REPLACE VIEW keystone.decisions AS
SELECT * FROM (
  SELECT 'P1' AS priority, 'Quality' AS area, 'Restore proof for ' || count(*) || ' claimed requirement(s)' AS decision,
         'Built or partial requirements whose tests are missing or failing: ' || string_agg(id, ', ') AS evidence, 'Engineering' AS owner
  FROM keystone.requirements WHERE proof = 'Claimed, not proven' HAVING count(*) > 0
  UNION ALL
  SELECT 'P1', 'Quality', 'Fix ' || sonar_issues || ' SonarQube issue(s) before the next merge', 'SonarQube Cloud, latest analysis', 'Engineering'
  FROM (SELECT sonar_issues FROM keystone.snapshots ORDER BY taken_at DESC LIMIT 1) s WHERE sonar_issues > 0
  UNION ALL
  SELECT 'P1', 'Delivery', 'Stabilise CI: ' || ci_success_percent || '% success in 7 days', 'target 90% or more', 'Engineering' FROM keystone.kpi_now WHERE ci_success_percent < 90
  UNION ALL
  SELECT 'P1', 'Clients', 'Agree fix priority with ' || client || ': ' || count(*) || ' open critical or high defect(s)',
         string_agg(id || ' ' || coalesce(product, ''), ', ' ORDER BY id), 'Owner with the client'
  FROM quality.defects WHERE state NOT IN ('closed', 'rejected', 'confirmed') AND severity IN ('critical', 'high') GROUP BY client
  UNION ALL
  SELECT 'P2', 'Plan', 'Release ' || release || ': confirm scope and date — ' || open || ' card(s) open' || CASE WHEN on_hold > 0 THEN ', ' || on_hold || ' on hold' ELSE '' END,
         CASE WHEN confidence LIKE 'low%'
              THEN 'No reliable date yet (' || confidence || '; a forecast needs 14 days). Pace now ' || recent_cards_per_day || ' cards a day over the last 3 days'
              ELSE '85% likely by ' || p85 || ' (average pace ' || cards_per_day || ' a day), by ' || coalesce(p85_recent_pace::text, 'no date') || ' at the recent pace; confidence ' || confidence END
         || CASE WHEN on_hold > 0 THEN '; ' || on_hold || ' card(s) on hold finish only when unblocked' ELSE '' END, 'Owner'
  FROM keystone.release_outlook WHERE open > 0 AND release = (SELECT release FROM keystone.release_outlook WHERE open > 0 ORDER BY string_to_array(release, '.')::int[] LIMIT 1)
  UNION ALL
  SELECT 'P2', 'Plan', 'Set target dates for ' || count(*) || ' open release(s)', 'Without due dates, lateness cannot be judged; the outlook shows likely dates', 'Owner'
  FROM keystone.release_outlook WHERE open > 0 HAVING count(*) > 0
  UNION ALL
  SELECT 'P2', 'Delivery', 'Review and merge ' || count(*) || ' open pull request(s)', string_agg('#' || number || ' ' || title, '; ' ORDER BY number), 'Owner'
  FROM keystone.open_pull_requests WHERE NOT draft HAVING count(*) > 0
  UNION ALL
  SELECT 'P2', 'Plan', 'Accept or drop ' || count(*) || ' proposed card(s)', 'OD-3; proposed cards wait for the owner', 'Owner'
  FROM keystone.issues WHERE proposed AND state = 'open' HAVING count(*) > 0
  UNION ALL
  SELECT 'P2', 'Plan', 'Plan the gap: ' || gap, 'From the matrices', 'Owner' FROM keystone.plan_gaps
  UNION ALL
  SELECT 'P3', 'Strategy', id || ': ' || decision, 'needed by ' || needed_by, 'Owner' FROM keystone.owner_decisions WHERE id <> 'OD-3'
  UNION ALL
  SELECT 'P3', 'Governance', 'Schedule ' || count(*) || ' standard(s) planned but not yet enforced', string_agg(name, ', '), 'Engineering'
  FROM keystone.standards WHERE status = 'planned' HAVING count(*) > 0
) d;
-- The scorecard: each measure against its target, with a verdict a reader can act on.
CREATE OR REPLACE VIEW keystone.scorecard AS
WITH r AS (SELECT count(*) FILTER (WHERE proof = 'Proven by tests') AS proven,
                  count(*) FILTER (WHERE status IN ('Built', 'Partial')) AS claimed,
                  count(*) AS total FROM keystone.requirements),
ru AS (SELECT count(*) FILTER (WHERE checked_by = 'Automated check') AS auto, count(*) AS total FROM keystone.rules),
st AS (SELECT count(*) FILTER (WHERE status = 'enforced') AS enforced, count(*) FILTER (WHERE status = 'not planned') AS unplanned, count(*) AS total FROM keystone.standards),
ci AS (SELECT count(*) FILTER (WHERE conclusion = 'success') AS ok, count(*) FILTER (WHERE conclusion IN ('success', 'failure')) AS total
       FROM keystone.ci_runs WHERE created_at > now() - interval '7 days'),
pr AS (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY open_minutes) AS median, count(*) AS n FROM keystone.pull_requests WHERE merged_at > now() - interval '30 days'),
cards AS (SELECT count(*) FILTER (WHERE closed_at > now() - interval '7 days' AND state_reason = 'completed') AS this_week,
                 count(*) FILTER (WHERE closed_at BETWEEN now() - interval '14 days' AND now() - interval '7 days' AND state_reason = 'completed') AS last_week,
                 count(*) FILTER (WHERE state = 'open') AS open, min(created_at)::date AS since FROM keystone.issues),
snap AS (SELECT * FROM keystone.snapshots ORDER BY taken_at DESC LIMIT 1),
br AS (SELECT count(*) FILTER (WHERE tools_built > 0) AS built, count(*) AS total, count(*) FILTER (WHERE free_or_open_source = 'No') AS no_free FROM keystone.branches),
fc AS (SELECT count(*) FILTER (WHERE open > 0) AS open_releases, max(forecast_date) AS last_date, max(cards_per_day) AS rate FROM keystone.release_forecast),
acme AS (SELECT count(*) FILTER (WHERE state NOT IN ('closed', 'rejected', 'confirmed')) AS open,
                count(*) FILTER (WHERE state NOT IN ('closed', 'rejected', 'confirmed') AND severity IN ('critical', 'high')) AS severe FROM quality.defects),
lastrun AS (SELECT count(*) FILTER (WHERE outcome = 'failed') AS unexpected, count(*) AS cases FROM quality.case_results)
SELECT v.* FROM r, ru, st, ci, pr, cards, snap, br, fc, acme, lastrun, LATERAL (VALUES
 (1, 'Requirements', 'Claimed requirements proven by tests', r.proven || ' of ' || r.claimed || ' (' || round(100.0 * r.proven / nullif(r.claimed, 0)) || '%)', '100%',
     CASE WHEN r.proven = r.claimed THEN 'On target' ELSE 'Attention' END, 'proof read from the test run of ' || to_char(snap.proof_as_of AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC'),
 (2, 'Requirements', 'Requirements built so far', r.claimed || ' of ' || r.total || ' (' || round(100.0 * r.claimed / nullif(r.total, 0)) || '%)', 'grows each release', 'Information', (r.total - r.claimed) || ' not built yet, planned by release'),
 (3, 'Quality', 'Tests in the latest run', snap.tests_total || ' run, ' || snap.tests_failed || ' failed', '0 failed', CASE WHEN snap.tests_failed = 0 THEN 'On target' ELSE 'Attention' END, 'Keystone''s own suite (reports/junit.xml)'),
 (4, 'Quality', 'SonarQube open issues', coalesce(snap.sonar_issues::text, 'not read'), '0', CASE WHEN snap.sonar_issues = 0 THEN 'On target' WHEN snap.sonar_issues IS NULL THEN 'Not measured' ELSE 'Attention' END, 'SonarQube Cloud, main analysis'),
 (5, 'Rule engine', 'Rules checked automatically', ru.auto || ' of ' || ru.total || ' (' || round(100.0 * ru.auto / nullif(ru.total, 0)) || '%)', '80% or more', CASE WHEN ru.auto >= 0.8 * ru.total THEN 'On target' ELSE 'Attention' END, 'The rest are enforced by review or documentation'),
 (6, 'Rule engine', 'Standards enforced by rules', st.enforced || ' of ' || st.total, 'every standard enforced or planned', CASE WHEN st.unplanned = 0 THEN 'On target' ELSE 'Attention' END, (st.total - st.enforced) || ' planned on cards; ' || st.unplanned || ' not planned'),
 (7, 'Capabilities', 'Capability branches with a built tool', br.built || ' of ' || br.total, 'grows each release', 'Information', br.no_free || ' branches without an open-source or free tool'),
 (8, 'Delivery', 'CI success rate, last 7 days', coalesce(round(100.0 * ci.ok / nullif(ci.total, 0)) || '%', 'no runs'), '90% or more', CASE WHEN ci.total = 0 THEN 'Not measured' WHEN ci.ok >= 0.9 * ci.total THEN 'On target' ELSE 'Attention' END, ci.ok || ' of ' || ci.total || ' completed runs passed'),
 (9, 'Delivery', 'Median pull request open-to-merge time, last 30 days', coalesce(round(pr.median::numeric) || ' min', 'no merges'), '24 h or less', CASE WHEN pr.n = 0 THEN 'Not measured' WHEN pr.median <= 1440 THEN 'On target' ELSE 'Attention' END, pr.n || ' merged pull requests; not DORA lead time (commit to production), which needs deployment data'),
 (10, 'Plan', 'Cards completed, last 7 days', cards.this_week::text, 'steady or rising',
     CASE WHEN cards.since > current_date - 14 THEN 'Information' WHEN cards.this_week >= cards.last_week THEN 'On target' ELSE 'Attention' END,
     CASE WHEN cards.since > current_date - 14 THEN 'board history starts ' || cards.since || ', too short to compare weeks' ELSE 'previous 7 days: ' || cards.last_week END || '; open now: ' || cards.open),
 (11, 'Plan', 'Open releases and forecast finish', fc.open_releases || ' releases', 'target dates set per release', 'Owner decision', 'at the last 14 days'' rate (' || fc.rate || ' cards a day) the last open release would finish around ' || coalesce(to_char(fc.last_date, 'YYYY-MM-DD'), '—') || '; a rate from a short history overstates what is sustainable. Milestones have no due dates, so lateness cannot be judged'),
 (12, 'Clients', 'Acme: open defects (critical or high)', acme.open || ' (' || acme.severe || ')', 'none critical; high trending down', CASE WHEN acme.severe = 0 THEN 'On target' ELSE 'Attention' END, 'filed in the client''s tracker with a reproducing test'),
 (13, 'Clients', 'Acme: unexpected failures in the latest run', lastrun.unexpected || ' of ' || lastrun.cases || ' cases', '0', CASE WHEN lastrun.unexpected = 0 THEN 'On target' ELSE 'Attention' END, 'failures reproducing known defects are not counted')
) AS v(position, area, measure, value, target, verdict, detail);
`;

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
ALTER TABLE keystone.cards ADD COLUMN IF NOT EXISTS release text;
ALTER TABLE keystone.requirements ADD COLUMN IF NOT EXISTS proof text;
ALTER TABLE keystone.pull_requests ADD COLUMN IF NOT EXISTS open_minutes numeric;
CREATE TABLE IF NOT EXISTS keystone.release_outlook (release text PRIMARY KEY, open int, p50 date, p85 date, p95 date, history_days int);
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS on_hold int;
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS p85_recent_pace date;
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS cards_per_day numeric;
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS recent_cards_per_day numeric;
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS confidence text;
CREATE TABLE IF NOT EXISTS keystone.owner_decisions (id text PRIMARY KEY, decision text, needed_by text);
CREATE TABLE IF NOT EXISTS keystone.open_pull_requests (number int PRIMARY KEY, title text, created_at timestamptz, draft boolean);
ALTER TABLE keystone.requirements ADD COLUMN IF NOT EXISTS tests int;
ALTER TABLE keystone.snapshots ADD COLUMN IF NOT EXISTS proof_as_of timestamptz;
CREATE TABLE IF NOT EXISTS keystone.issues (number int PRIMARY KEY, title text, state text, state_reason text, created_at timestamptz, closed_at timestamptz, milestone text, release text, type text, area text, proposed boolean);
${PRODUCT_SET_SCHEMA}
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

/** Up to max pages of 100 from a REST list route. */
function pages(route, max) {
  const all = [];
  for (let page = 1; page <= max; page++) {
    const batch = safe(() => gh(`${route}${route.includes('?') ? '&' : '?'}per_page=100&page=${page}`), []);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

function sonarIssues() {
  return safe(() => {
    const token = run(
      'security',
      ['find-generic-password', '-s', 'sonarcloud-token', '-a', 'asirigunarathna', '-w'],
      {
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    ).trim();
    const out = run('curl', [
      '-sf',
      '-u',
      `${token}:`,
      'https://sonarcloud.io/api/issues/search?componentKeys=asirigunarathna_keystone-automation&resolved=false&ps=1',
    ]);
    return JSON.parse(out).total;
  }, null);
}

function keystoneSql() {
  const plan = readPlan(root);
  const { rows, tools: toolExtra } = productSet(root, plan);
  const label = (issue, prefix) =>
    issue.labels
      .map((l) => l.name)
      .find((n) => n.startsWith(prefix))
      ?.slice(prefix.length) ?? null;
  const issues = pages(`repos/${repoSlug}/issues?state=all`, 10)
    .filter((i) => !i.pull_request)
    .map((i) => ({
      number: i.number,
      title: i.title,
      state: i.state,
      state_reason: i.state_reason ?? null,
      created_at: i.created_at,
      closed_at: i.closed_at,
      milestone: i.milestone?.title ?? null,
      release: /\((\d+\.\d+\.\d+)\)/.exec(i.milestone?.title ?? '')?.[1] ?? null,
      type: label(i, 'type:'),
      area: label(i, 'area:'),
      proposed: i.labels.some((l) => l.name === 'proposed'),
    }));
  const releases = safe(
    () => run('git', ['tag', '-l', 'v*', '--format=%(refname:short) %(creatordate:iso-strict)']),
    '',
  )
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [tag, at] = l.split(' ');
      return { tag, released_at: at };
    });
  const pulls = pages(`repos/${repoSlug}/pulls?state=closed&sort=updated&direction=desc`, 5)
    .filter((p) => p.merged_at)
    .map((p) => ({
      number: p.number,
      title: p.title,
      kind: /^(\w+)/.exec(p.title)?.[1]?.toLowerCase() ?? 'other',
      created_at: p.created_at,
      merged_at: p.merged_at,
      lead_hours: Math.round(((new Date(p.merged_at) - new Date(p.created_at)) / 36e5) * 10) / 10,
      open_minutes: Math.round(((new Date(p.merged_at) - new Date(p.created_at)) / 6e4) * 10) / 10,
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
        release: plan.get(`#${m[1]}`)?.release ?? null,
      });
  }
  const srs = read(path.join(root, 'docs/product/srs.md'));
  const proof = read(path.join(root, 'reports/srs-status.md'));
  // "Generation and setup (GEN)" rather than "GEN": area names from the SRS headings.
  const areas = new Map(
    [...srs.matchAll(/^### ([^(\n]{1,80}) \(([A-Z]{3})\)/gm)].map((m) => [m[2], `${m[1].trim()} (${m[2]})`]),
  );
  areas.set('NFR', 'Non-functional (NFR)');
  const areaName = (code) => areas.get(code) ?? code;
  const requirements = srs
    .split('\n')
    .map((l) => l.split('|').map((c) => c.trim()))
    .filter((c) => /^[A-Z]{3}-\d+$/.test(c[1] ?? ''))
    .map((c) => ({
      id: c[1],
      area: areaName(c[1].split('-')[0]),
      statement: c[2],
      status: c[3].split(' ')[0],
      proven: new RegExp(`\\| ${c[1]} \\|[^|]*\\| proven`).test(proof),
    }))
    .map((r) => ({
      ...r,
      // Plain states: a requirement not built yet cannot be proven, so it is not "unproven".
      proof: r.proven
        ? 'Proven by tests'
        : ['Built', 'Partial'].includes(r.status)
          ? 'Claimed, not proven'
          : 'Not built yet',
      tests: Number(new RegExp(`\\| ${r.id} \\|[^|]*\\|[^|]*\\| (\\d{1,5}) tests`).exec(proof)?.[1] ?? 0),
    }));
  const landscape = JSON.parse(read(path.join(root, 'catalogue/landscape.json')));
  const tools = landscape.branches.flatMap((b) =>
    b.tools.map((t) => ({
      branch: b.name,
      branch_group: landscape.groups.find((g) => g.key === b.group)?.name ?? b.group,
      tool: t.name,
      licence: t.licence,
      parity_level: t.level ?? 'P0',
      status:
        t.status === 'built'
          ? 'built'
          : t.status === 'partial' || (t.level && t.level !== 'P0')
            ? 'partly reached'
            : 'catalogued',
      ...toolExtra(t, b.name),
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
  // Release outlook: the observed daily throughput, replayed (Monte Carlo) over the open cards.
  // Throughput counts delivered work only: cards closed within ten minutes of being opened are
  // records of work already done, and today is not over yet.
  const today = new Date().toISOString().slice(0, 10);
  const completedOn = issues
    .filter((i) => i.state_reason === 'completed' && i.closed_at)
    .filter((i) => new Date(i.closed_at) - new Date(i.created_at) >= 10 * 6e4)
    .map((i) => i.closed_at.slice(0, 10));
  const firstDay =
    issues.map((i) => i.created_at.slice(0, 10)).sort((a, b) => a.localeCompare(b))[0] ?? today;
  const dailyCompleted = [];
  for (
    let d = new Date(`${firstDay}T00:00:00Z`);
    d.toISOString().slice(0, 10) < today && dailyCompleted.length < 400;
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const day = d.toISOString().slice(0, 10);
    dailyCompleted.push(completedOn.filter((c) => c === day).length);
  }
  const window = dailyCompleted.slice(-28);
  const recent = dailyCompleted.slice(-3);
  const mean = (list) => (list.length ? list.reduce((n, x) => n + x, 0) / list.length : 0);
  const spread = Math.sqrt(mean(window.map((x) => (x - mean(window)) ** 2))) / (mean(window) || 1);
  const confidence =
    window.length < 14 || spread > 1
      ? `low: ${window.length} days of history, pace varies ${Math.round(spread * 100)}%`
      : window.length < 42
        ? `medium: ${window.length} days of history`
        : `high: ${window.length} days of history`;
  const byRelease = new Map();
  const onHold = new Map();
  for (const c of cards.filter((x) => /^\d+\.\d+\.\d+$/.test(x.release ?? ''))) {
    byRelease.set(c.release, (byRelease.get(c.release) ?? 0) + (c.status === 'Done' ? 0 : 1));
    onHold.set(c.release, (onHold.get(c.release) ?? 0) + (c.status === 'Hold' ? 1 : 0));
  }
  const order = (v) =>
    v
      .split('.')
      .map(Number)
      .reduce((n, x) => n * 1000 + x, 0);
  const openReleases = [...byRelease]
    .map(([release, open]) => ({ release, open }))
    .sort((a, b) => order(a.release) - order(b.release));
  const recentOutlook = releaseOutlook({ dailyCompleted: recent, releases: openReleases, today });
  const outlook = releaseOutlook({ dailyCompleted: window, releases: openReleases, today }).map((o, i) => ({
    ...o,
    on_hold: onHold.get(o.release) ?? 0,
    p85_recent_pace: recentOutlook[i].p85,
    cards_per_day: Math.round(mean(window) * 10) / 10,
    recent_cards_per_day: Math.round(mean(recent) * 10) / 10,
    confidence,
  }));
  const ownerDecisions = [
    ...read(path.join(root, 'docs/product/plan.md')).matchAll(
      /^\| (OD-\d{1,3}) \| ([^|]{1,300}) \| ([^|]{1,120}) \|$/gm,
    ),
  ].map((m) => ({
    id: m[1],
    decision: m[2].trim(),
    needed_by: m[3].trim(),
  }));
  const openPulls = safe(() => gh(`repos/${repoSlug}/pulls?state=open&per_page=100`), []).map((p) => ({
    number: p.number,
    title: p.title,
    created_at: p.created_at,
    draft: p.draft,
  }));
  return [
    `TRUNCATE keystone.cards, keystone.requirements, keystone.tools, keystone.issues, ${PRODUCT_SET_TABLES.join(', ')};\n`,
    ...Object.entries(rows).map(([table, list]) => insert(table, list)),
    insert('keystone.issues', issues),
    'TRUNCATE keystone.release_outlook, keystone.owner_decisions, keystone.open_pull_requests;\n',
    insert('keystone.release_outlook', outlook),
    insert('keystone.owner_decisions', ownerDecisions),
    insert('keystone.open_pull_requests', openPulls),
    insert('keystone.releases', releases, ' ON CONFLICT (tag) DO NOTHING'),
    insert(
      'keystone.pull_requests',
      pulls,
      ' ON CONFLICT (number) DO UPDATE SET open_minutes = EXCLUDED.open_minutes',
    ),
    insert('keystone.ci_runs', ci, ' ON CONFLICT (id) DO NOTHING'),
    insert('keystone.cards', cards),
    insert('keystone.requirements', requirements),
    insert('keystone.tools', tools),
    insert(
      'keystone.documents',
      [
        ...docs('docs/product/versions/index.json', 'product book'),
        ...docs('docs/marketing/versions/index.json', 'sales brochure'),
        ...docs('docs/matrices/versions/index.json', 'matrices'),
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
        sonar_issues: sonarIssues(),
        // The proof is only as fresh as the last test run it was read from.
        proof_as_of: existsSync(path.join(root, 'reports/junit.xml'))
          ? statSync(path.join(root, 'reports/junit.xml')).mtime.toISOString()
          : null,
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

/** Places cards without a position: left to right, a new row when 24 columns are used. */
function flow(cards) {
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  return cards.map((card) => {
    if (card.row !== undefined) return card;
    const w = card.w ?? 12;
    const h = card.h ?? 6;
    if (x + w > 24) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    const at = { ...card, row: y, col: x, w, h };
    x += w;
    rowHeight = Math.max(rowHeight, h);
    return at;
  });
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
    i < 30 &&
    ![
      'release_forecast',
      'scorecard',
      'plan_gaps',
      'defects',
      'product_health',
      'run_trend',
      'defect_age',
    ].every((n) => tables.some((t) => t.name === n));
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
  const made = new Map();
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
    // Tabs: each gets a temporary negative id; its cards flow left to right in 24 columns.
    const tabs = (dash.tabs ?? [{ name: null, cards: dash.cards }]).map((t, i) => ({ ...t, id: -(i + 1) }));
    const placed = tabs.flatMap((t) =>
      flow(t.cards).map((card) => ({ ...card, tab: t.name ? t.id : undefined })),
    );
    const dashcards = [];
    for (const [i, card] of placed.entries()) {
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
              // SQL only where order matters more than drill-through (releases in version order).
              dataset_query: card.sql
                ? { database: db, type: 'native', native: { query: card.sql } }
                : { database: db, type: 'query', query: card.query },
              visualization_settings: card.settings ?? {},
            },
            s,
          );
      dashcards.push({
        id: -(i + 1),
        ...(card.tab ? { dashboard_tab_id: card.tab } : {}),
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
              // {{dashboard:<name>}} links to a dashboard provisioned before this one.
              text: card.text.replaceAll(
                /\{\{dashboard:([^}]{1,120})\}\}/g,
                (_, name) => `/dashboard/${made.get(name) ?? ''}`,
              ),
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
    await mb(
      'PUT',
      `/dashboard/${created.id}`,
      {
        dashcards,
        tabs: tabs.filter((t) => t.name).map((t) => ({ id: t.id, name: t.name })),
        parameters: dash.parameters ?? [],
      },
      s,
    );
    made.set(dash.name, created.id);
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
  psql(VIEWS);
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
