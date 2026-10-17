/**
 * Keystone insights (#530, #542): live, interactive dashboards over a Postgres store of quality
 * data — Keystone 360 for the IP and a portfolio view per client (Acme: the forge products) — in
 * Metabase, provisioned from code. Local only, deterministic loading (ADR 0011).
 *
 *   npm run insights -- up                                  start Postgres and Metabase (compose/insights.yaml)
 *   npm run insights -- load [--client acme --repo <path>]  load Keystone data, and a client framework's runs
 *   npm run insights -- provision                           create the dashboards (idempotent)
 *   npm run insights -- apply [--yes]                       carry out the decisions recorded in Keystone 360 (#556)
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
  decisionItems,
  planDecision,
  PRODUCT_SET_SCHEMA,
  PRODUCT_SET_TABLES,
  productSet,
  readProposals,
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
-- Decisions to make now: rules over the live data (ADR 0011), most urgent first. Rows with a
-- kind open the matching items in the decision inbox. Client product defects belong to the
-- client's dashboard; here only what Keystone itself must act on.
DROP VIEW IF EXISTS keystone.decisions;
CREATE VIEW keystone.decisions AS
SELECT * FROM (
  SELECT 'P1' AS priority, 'Quality' AS area, 'Restore proof for ' || count(*) || ' claimed requirement(s)' AS decision,
         'Built or partial requirements whose tests are missing or failing: ' || string_agg(id, ', ') AS evidence, 'Engineering' AS owner, NULL::text AS kind
  FROM keystone.requirements WHERE proof = 'Claimed, not proven' HAVING count(*) > 0
  UNION ALL
  SELECT 'P1', 'Quality', 'Fix ' || sonar_issues || ' SonarQube issue(s) before the next merge', 'SonarQube Cloud, latest analysis', 'Engineering', NULL
  FROM (SELECT sonar_issues FROM keystone.snapshots ORDER BY taken_at DESC LIMIT 1) s WHERE sonar_issues > 0
  UNION ALL
  SELECT 'P1', 'Delivery', 'Stabilise CI: ' || ci_success_percent || '% success in 7 days', 'target 90% or more', 'Engineering', NULL FROM keystone.kpi_now WHERE ci_success_percent < 90
  UNION ALL
  SELECT 'P1', 'Clients', initcap(client) || ' framework: explain ' || count(*) || ' failing case(s)',
         'Keystone explains every failure: no filed defect reproduces these; triage, then file the defect or fix the test', 'Engineering', NULL
  FROM quality.case_results WHERE outcome = 'failed' GROUP BY client
  UNION ALL
  SELECT CASE WHEN kind IN ('Pull request', 'Proposed card') THEN 'P2' WHEN kind = 'Release date' THEN 'P2' ELSE 'P3' END, 'Inbox',
         'Decide ' || count(*) || ' ' || lower(kind) || '(s)',
         'recommended: ' || string_agg(DISTINCT recommendation, ', ') || ' — click to open them in the inbox below', 'Owner', kind
  FROM keystone.decision_inbox WHERE choice IS NULL GROUP BY kind
  UNION ALL
  SELECT 'P2', 'Inbox', count(*) || ' decision(s) recorded, waiting to be applied', string_agg(item || ': ' || choice, '; '), 'Keystone', 'Recorded'
  FROM keystone.decision_inbox WHERE choice IS NOT NULL AND applied_at IS NULL HAVING count(*) > 0
  UNION ALL
  SELECT 'P2', 'Plan', 'Plan the gap: ' || gap, 'From the matrices', 'Owner', NULL FROM keystone.plan_gaps
  UNION ALL
  SELECT 'P3', 'Governance', 'Schedule ' || count(*) || ' standard(s) planned but not yet enforced', string_agg(name, ', '), 'Engineering', NULL
  FROM keystone.standards WHERE status = 'planned' HAVING count(*) > 0
) d;
-- Capability scorecard: per QA/QE capability, how far its tools are adapted and what is next.
DROP VIEW IF EXISTS keystone.capability_scorecard;
DROP VIEW IF EXISTS quality.case_speed;
CREATE VIEW keystone.capability_scorecard AS
SELECT b.branch_group, b.name AS capability, b.status, b.next_release,
  count(t.*) AS tools,
  count(t.*) FILTER (WHERE t.status = 'built') AS built,
  count(t.*) FILTER (WHERE t.status = 'partly reached') AS partly_reached,
  count(t.*) FILTER (WHERE t.licence_kind = 'open-source') AS open_source_options,
  count(t.*) FILTER (WHERE t.licence_kind = 'commercial') AS commercial_options,
  round(100.0 * count(t.*) FILTER (WHERE t.status = 'built') / nullif(count(t.*), 0)) AS built_percent,
  round(100.0 * count(t.*) FILTER (WHERE t.status IN ('built', 'partly reached')) / nullif(count(t.*), 0)) AS reached_percent,
  string_agg(t.tool, ', ' ORDER BY t.status = 'built' DESC, t.tool) FILTER (WHERE t.status IN ('built', 'partly reached')) AS adapted_tools
FROM keystone.branches b LEFT JOIN keystone.tools t ON t.branch = b.name
GROUP BY b.branch_group, b.name, b.status, b.next_release;
-- What a client must decide about its products (the client dashboard; not Keystone 360).
CREATE OR REPLACE VIEW quality.client_decisions AS
SELECT * FROM (
  SELECT client, 'P1' AS priority, 'Agree fix priority with the product teams: ' || count(*) || ' open critical or high defect(s)' AS decision,
         string_agg(id || ' (' || coalesce(product, '?') || ')', ', ' ORDER BY id) AS evidence, 'QA lead with product owners' AS owner
  FROM quality.defects WHERE state NOT IN ('closed', 'rejected', 'confirmed') AND severity IN ('critical', 'high') GROUP BY client
  UNION ALL
  SELECT client, 'P1', 'Triage ' || count(*) || ' failing case(s) no defect explains', string_agg(title, '; '), 'QA engineers'
  FROM quality.case_results WHERE outcome = 'failed' GROUP BY client
  UNION ALL
  SELECT client, 'P2', product || ': ' || count(*) || ' measurement(s) over budget', string_agg(name || ' ' || value || ' ' || coalesce(unit, '') || ' (max ' || budget_max || ')', '; '), 'Performance engineer'
  FROM quality.metrics WHERE over_budget GROUP BY client, product
  UNION ALL
  SELECT client, 'P2', 'Close coverage gap: ' || name, detail, coalesce(owner, 'QA lead')
  FROM quality.client_kpis WHERE id IN ('platform-coverage', 'risk-coverage') AND value < 100
  UNION ALL
  SELECT client, 'P3', 'Start measuring: ' || string_agg(name, ', '), 'targeted KPIs without data yet', 'QA lead'
  FROM quality.client_kpis WHERE measured = 'targeted, no data yet' GROUP BY client
) d;
-- Software delivery (#557): weekly flow of cards. Cycle time is open-to-done, the only span the
-- board history holds; cards closed within ten minutes are records of done work and left out.
CREATE OR REPLACE VIEW keystone.weekly_flow AS
WITH weeks AS (SELECT generate_series(date_trunc('week', min(created_at)), date_trunc('week', now()), interval '1 week') AS week FROM keystone.issues)
SELECT week::date AS week,
  (SELECT count(*) FROM keystone.issues i WHERE date_trunc('week', i.created_at) = week) AS created,
  (SELECT count(*) FROM keystone.issues i WHERE date_trunc('week', i.closed_at) = week AND i.state_reason = 'completed') AS completed,
  (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM i.closed_at - i.created_at) / 86400))::numeric, 1)
     FROM keystone.issues i WHERE date_trunc('week', i.closed_at) = week AND i.state_reason = 'completed' AND i.closed_at - i.created_at >= interval '10 minutes') AS median_cycle_days
FROM weeks;
-- Code review health: pull request cycle and review per week.
CREATE OR REPLACE VIEW keystone.pr_weekly AS
SELECT date_trunc('week', merged_at)::date AS week, count(*) AS merged,
  round((percentile_cont(0.5) WITHIN GROUP (ORDER BY open_minutes))::numeric) AS median_open_minutes,
  round((percentile_cont(0.9) WITHIN GROUP (ORDER BY open_minutes))::numeric) AS p90_open_minutes,
  round(100.0 * count(*) FILTER (WHERE reviews > 0) / nullif(count(*) FILTER (WHERE reviews IS NOT NULL), 0)) AS reviewed_percent,
  round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM first_review_at - created_at) / 3600))::numeric, 1) AS median_hours_to_first_review,
  round(avg(additions + deletions)) AS average_lines_changed
FROM keystone.pull_requests WHERE merged_at IS NOT NULL GROUP BY 1;
CREATE OR REPLACE VIEW keystone.pr_daily AS
SELECT merged_at::date AS day, count(*) AS merged,
  round((percentile_cont(0.5) WITHIN GROUP (ORDER BY open_minutes))::numeric) AS median_open_minutes,
  round((percentile_cont(0.9) WITHIN GROUP (ORDER BY open_minutes))::numeric) AS p90_open_minutes,
  round(100.0 * count(*) FILTER (WHERE reviews > 0) / nullif(count(*) FILTER (WHERE reviews IS NOT NULL), 0)) AS reviewed_percent,
  round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM first_review_at - created_at) / 3600))::numeric, 1) AS median_hours_to_first_review,
  round(avg(additions + deletions)) AS average_lines_changed
FROM keystone.pull_requests WHERE merged_at IS NOT NULL GROUP BY 1;
CREATE OR REPLACE VIEW keystone.pr_size AS
SELECT number, title, kind, merged_at, additions, deletions, changed_files, reviews,
  CASE WHEN additions + deletions < 50 THEN '1 XS (<50 lines)' WHEN additions + deletions < 200 THEN '2 S (<200)'
       WHEN additions + deletions < 500 THEN '3 M (<500)' WHEN additions + deletions < 1000 THEN '4 L (<1000)' ELSE '5 XL (1000+)' END AS size
FROM keystone.pull_requests WHERE additions IS NOT NULL;
CREATE OR REPLACE VIEW keystone.open_pr_age AS
SELECT number, title, draft, created_at, round(extract(epoch FROM now() - created_at) / 86400, 1) AS age_days,
  CASE WHEN now() - created_at < interval '1 day' THEN '1 under a day' WHEN now() - created_at < interval '3 days' THEN '2 1-3 days'
       WHEN now() - created_at < interval '14 days' THEN '3 3-14 days' ELSE '4 stale (14+ days)' END AS age_band
FROM keystone.open_pull_requests;
CREATE OR REPLACE VIEW keystone.oldest_open_cards AS
SELECT number, title, milestone, type, area, created_at, round(extract(epoch FROM now() - created_at) / 86400, 1) AS age_days
FROM keystone.issues WHERE state = 'open' AND NOT proposed;
-- QA automation (client): time to green after a red run, and the run-time p95 per day.
CREATE OR REPLACE VIEW quality.time_to_green AS
SELECT r.client, r.env, r.started_at AS red_at,
  (SELECT min(g.started_at) FROM quality.runs g WHERE g.client = r.client AND g.env = r.env AND g.started_at > r.started_at AND g.status = 'passed') AS green_at,
  round(extract(epoch FROM (SELECT min(g.started_at) FROM quality.runs g WHERE g.client = r.client AND g.env = r.env AND g.started_at > r.started_at AND g.status = 'passed') - r.started_at) / 3600, 1) AS hours_to_green
FROM quality.runs r
WHERE r.status = 'failed' AND NOT EXISTS (
  SELECT 1 FROM quality.runs p WHERE p.client = r.client AND p.env = r.env AND p.status = 'failed'
    AND p.started_at < r.started_at AND NOT EXISTS (SELECT 1 FROM quality.runs q WHERE q.client = r.client AND q.env = r.env AND q.status = 'passed' AND q.started_at BETWEEN p.started_at AND r.started_at));
CREATE OR REPLACE VIEW quality.suite_health AS
SELECT client,
  round(100.0 * sum(passed) / nullif(sum(passed + failed), 0), 1) AS pass_percent,
  round(100.0 * sum(flaky) / nullif(sum(passed + failed + flaky), 0), 2) AS flaky_percent,
  round((percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_minutes))::numeric, 1) AS p95_run_minutes,
  (SELECT round(avg(hours_to_green), 1) FROM quality.time_to_green t WHERE t.client = r.client) AS mean_hours_to_green,
  count(*) AS runs
FROM quality.runs r GROUP BY client;
CREATE OR REPLACE VIEW quality.case_speed AS
SELECT client, product, project, test_type, title, duration_seconds, outcome,
  CASE WHEN retries > 0 THEN 'flaky (passed on retry)' ELSE 'stable' END AS stability
FROM quality.case_results;
-- Outside the box (#557): what Keystone gives a client beyond running tests, each with evidence.
CREATE OR REPLACE VIEW quality.beyond_testing AS
SELECT c.client, v.* FROM (SELECT DISTINCT client FROM quality.runs) c, LATERAL (VALUES
 (1, 'Every failure explained', (SELECT count(*) FROM quality.case_results r WHERE r.client = c.client AND r.outcome = 'failed') || ' unexplained failures in ' || (SELECT count(*) FROM quality.case_results r WHERE r.client = c.client) || ' cases', 'A failing case either reproduces a filed defect or is triaged; nothing is left as noise'),
 (2, 'Defects in your tracker, with proof', (SELECT count(*) FILTER (WHERE ticket IS NOT NULL) || ' of ' || count(*) FROM quality.defects d WHERE d.client = c.client) || ' defects filed with a reproducing test', 'Found, traced, filed once (deduplicated) and confirmed when fixed'),
 (3, 'Requirements traced to tests', coalesce((SELECT value || unit || ' — ' || detail FROM quality.client_kpis k WHERE k.client = c.client AND k.id = 'requirement-coverage'), 'not measured'), 'Each requirement has the tests that prove it'),
 (4, 'Risk-based coverage', coalesce((SELECT value || unit || ' — ' || detail FROM quality.client_kpis k WHERE k.client = c.client AND k.id = 'risk-coverage'), 'not measured'), 'Testing effort follows the product risks you rated'),
 (5, 'Platforms your users actually use', coalesce((SELECT value || unit || ' — ' || detail FROM quality.client_kpis k WHERE k.client = c.client AND k.id = 'platform-coverage'), 'not measured'), 'Browsers and devices sampled by their share of your users'),
 (6, 'Industry KPIs, measured', (SELECT count(*) FILTER (WHERE measured = 'measured') || ' of ' || count(*) FROM quality.client_kpis k WHERE k.client = c.client) || ' catalogue KPIs measured', 'Defect, coverage, automation, delivery and operations KPIs against targets'),
 (7, 'Decisions prepared for you', (SELECT count(*) FROM quality.client_decisions d WHERE d.client = c.client) || ' open decisions with evidence', 'What to fix, triage or start measuring, ranked'),
 (8, 'Early warning and trend', coalesce((SELECT pass_percent || '% pass over ' || runs || ' runs; red to green in ' || mean_hours_to_green || ' h on average' FROM quality.suite_health s WHERE s.client = c.client), 'no runs yet'), 'Every run kept; trends, flakiness and time to green watched'),
 (9, 'Standards behind every check', (SELECT (SELECT count(*) FROM keystone.rules) || ' rules; ' || count(DISTINCT rule_id) || ' cite their sources, from ' || count(DISTINCT origin) || ' origins' FROM keystone.rule_sources), 'ISTQB, ISO/IEC/IEEE, OWASP, WCAG, DORA and more, enforced by the rule engine'),
 (10, 'Market-aware tooling', (SELECT count(*) || ' tools tracked across ' || count(DISTINCT branch) || ' capabilities' FROM keystone.tools), 'Your tools stay; alternatives are known, open source first')
) AS v(position, practice, evidence, what_it_gives);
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
ALTER TABLE quality.case_results ADD COLUMN IF NOT EXISTS test_type text;
ALTER TABLE keystone.cards ADD COLUMN IF NOT EXISTS release text;
ALTER TABLE keystone.requirements ADD COLUMN IF NOT EXISTS proof text;
ALTER TABLE keystone.pull_requests ADD COLUMN IF NOT EXISTS open_minutes numeric;
ALTER TABLE keystone.pull_requests ADD COLUMN IF NOT EXISTS additions int;
ALTER TABLE keystone.pull_requests ADD COLUMN IF NOT EXISTS deletions int;
ALTER TABLE keystone.pull_requests ADD COLUMN IF NOT EXISTS changed_files int;
ALTER TABLE keystone.pull_requests ADD COLUMN IF NOT EXISTS reviews int;
ALTER TABLE keystone.pull_requests ADD COLUMN IF NOT EXISTS first_review_at timestamptz;
CREATE TABLE IF NOT EXISTS keystone.code_quality (taken_at timestamptz PRIMARY KEY, ncloc int, complexity int, cognitive_complexity int, duplicated_lines_density numeric, code_smells int, bugs int, vulnerabilities int, debt_minutes int);
CREATE TABLE IF NOT EXISTS keystone.code_hotspots (path text PRIMARY KEY, ncloc int, cognitive_complexity int, complexity int);
CREATE TABLE IF NOT EXISTS keystone.release_outlook (release text PRIMARY KEY, open int, p50 date, p85 date, p95 date, history_days int);
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS on_hold int;
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS p85_recent_pace date;
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS cards_per_day numeric;
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS recent_cards_per_day numeric;
ALTER TABLE keystone.release_outlook ADD COLUMN IF NOT EXISTS confidence text;
CREATE TABLE IF NOT EXISTS keystone.decision_inbox (id text PRIMARY KEY, kind text, item text, recommendation text, rationale text, source text, link text, priority text, seen_at timestamptz, choice text, note text, decided_at timestamptz, applied_at timestamptz, applied_result text);
CREATE TABLE IF NOT EXISTS keystone.owner_decisions (id text PRIMARY KEY, decision text, needed_by text);
CREATE TABLE IF NOT EXISTS keystone.open_pull_requests (number int PRIMARY KEY, title text, created_at timestamptz, draft boolean);
ALTER TABLE keystone.requirements ADD COLUMN IF NOT EXISTS tests int;
ALTER TABLE keystone.snapshots ADD COLUMN IF NOT EXISTS proof_as_of timestamptz;
CREATE TABLE IF NOT EXISTS keystone.issues (number int PRIMARY KEY, title text, state text, state_reason text, created_at timestamptz, closed_at timestamptz, milestone text, release text, type text, area text, proposed boolean);
${PRODUCT_SET_SCHEMA}
CREATE TABLE IF NOT EXISTS quality.metrics (run_id text, client text, product text, case_title text, name text, value numeric, unit text, budget_max numeric, over_budget boolean);
CREATE TABLE IF NOT EXISTS quality.client_kpis (client text, id text, name text, family text, value numeric, unit text, detail text, target text, owner text, measured text, PRIMARY KEY (client, id));
CREATE TABLE IF NOT EXISTS quality.client_modules (client text, module text, kind text, version text, status text, description text, PRIMARY KEY (client, module));
CREATE TABLE IF NOT EXISTS quality.client_dimensions (client text, dimension text, id text, name text, standard text, rules text, keystone text, card text, cases int, passed int, known_defects int, status text, PRIMARY KEY (client, id));
ALTER TABLE quality.client_dimensions ADD COLUMN IF NOT EXISTS note text;
CREATE TABLE IF NOT EXISTS quality.client_evidence (client text, kpi text, name text, baseline numeric, now numeric, change numeric, target numeric, better text, verdict text, confidence text, next_value numeric, next_low numeric, next_high numeric, to_target text, PRIMARY KEY (client, kpi));
CREATE TABLE IF NOT EXISTS quality.client_forecasts (client text, kpi text, name text, step int, value numeric, low numeric, high numeric);
CREATE TABLE IF NOT EXISTS quality.client_trace (client text, requirement text, story text, title text, sprint text, development int, commits text, verdict text, criteria int, automated int, manual int, delivered text, production text, gaps text, gap_count int);
CREATE TABLE IF NOT EXISTS quality.client_manual (client text, story text, title text, charter_no int, type text, level text, charter text, owner text, timebox_minutes int);
CREATE TABLE IF NOT EXISTS quality.client_automation (client text, story text, criterion text, verdict text, reason text);
CREATE TABLE IF NOT EXISTS quality.client_sessions (client text, at timestamptz, story text, requirement text, criteria text, type text, result text, tester text, env text, notes text);
CREATE TABLE IF NOT EXISTS quality.clients (client text PRIMARY KEY, display text, short text);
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

/** Size and review of merged pull requests not yet known (fetched once per pull request). */
function pullDetailsSql() {
  const missing = psql(
    '\\pset format unaligned\n\\pset tuples_only on\nSELECT number FROM keystone.pull_requests WHERE additions IS NULL ORDER BY number DESC LIMIT 250;\n',
  )
    .trim()
    .split('\n')
    .filter(Boolean);
  return missing
    .map((n) =>
      safe(() => {
        const p = gh(`repos/${repoSlug}/pulls/${n}`);
        const reviews = gh(`repos/${repoSlug}/pulls/${n}/reviews?per_page=100`).filter(
          (r) => r.user?.type !== 'Bot' || r.user?.login?.includes('copilot'),
        );
        const first = reviews.map((r) => r.submitted_at).sort((a, b) => a.localeCompare(b))[0] ?? null;
        return `UPDATE keystone.pull_requests SET additions = ${p.additions}, deletions = ${p.deletions}, changed_files = ${p.changed_files}, reviews = ${reviews.length}, first_review_at = ${lit(first)} WHERE number = ${Number(n)};\n`;
      }, ''),
    )
    .join('');
}

/** Code simplicity from SonarQube Cloud: totals per load and the most complex files. */
function codeQualitySql() {
  return safe(() => {
    const token = run(
      'security',
      ['find-generic-password', '-s', 'sonarcloud-token', '-a', 'asirigunarathna', '-w'],
      {
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    ).trim();
    const sonar = (route) =>
      JSON.parse(run('curl', ['-sf', '-u', `${token}:`, `https://sonarcloud.io/api/${route}`]));
    const key = 'asirigunarathna_keystone-automation';
    const m = Object.fromEntries(
      sonar(
        `measures/component?component=${key}&metricKeys=ncloc,complexity,cognitive_complexity,duplicated_lines_density,code_smells,bugs,vulnerabilities,sqale_index`,
      ).component.measures.map((x) => [x.metric, Number(x.value)]),
    );
    const files = sonar(
      `measures/component_tree?component=${key}&metricKeys=cognitive_complexity,complexity,ncloc&qualifiers=FIL&s=metric&metricSort=cognitive_complexity&asc=false&ps=20`,
    ).components.map((c) => {
      const v = Object.fromEntries(c.measures.map((x) => [x.metric, Number(x.value)]));
      return {
        path: c.path,
        ncloc: v.ncloc ?? null,
        cognitive_complexity: v.cognitive_complexity ?? null,
        complexity: v.complexity ?? null,
      };
    });
    return [
      insert('keystone.code_quality', [
        {
          taken_at: new Date().toISOString(),
          ncloc: m.ncloc,
          complexity: m.complexity,
          cognitive_complexity: m.cognitive_complexity,
          duplicated_lines_density: m.duplicated_lines_density,
          code_smells: m.code_smells,
          bugs: m.bugs,
          vulnerabilities: m.vulnerabilities,
          debt_minutes: m.sqale_index,
        },
      ]),
      'TRUNCATE keystone.code_hotspots;\n',
      insert('keystone.code_hotspots', files),
    ].join('');
  }, '');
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
  const loadedAt = new Date().toISOString();
  const plan = readPlan(root);
  const { rows, tools: toolExtra } = productSet(root, plan);
  const label = (issue, prefix) =>
    issue.labels
      .map((l) => l.name)
      .find((n) => n.startsWith(prefix))
      ?.slice(prefix.length) ?? null;
  const rawIssues = pages(`repos/${repoSlug}/issues?state=all`, 10).filter((i) => !i.pull_request);
  const issues = rawIssues.map((i) => ({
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
  // The decision inbox: rule-based recommendations; the owner's choices survive every load.
  const green = (pull) =>
    safe(() => {
      const sha = gh(`repos/${repoSlug}/pulls/${pull.number}`).head.sha;
      const runs = gh(`repos/${repoSlug}/commits/${sha}/check-runs?per_page=50`).check_runs;
      return (
        runs.length > 0 &&
        runs.every(
          (r) => r.status === 'completed' && ['success', 'skipped', 'neutral'].includes(r.conclusion),
        )
      );
    }, false);
  const inbox = decisionItems({
    issues: rawIssues.map((i) => ({
      number: i.number,
      title: i.title,
      state: i.state,
      proposed: i.labels.some((l) => l.name === 'proposed'),
      release: /\((\d+\.\d+\.\d+)\)/.exec(i.milestone?.title ?? '')?.[1] ?? null,
      ready: ['**Summary:**', '**Context:**', '**Done when:**'].every((k) => (i.body ?? '').includes(k)),
    })),
    ownerDecisions,
    outlook: outlook.map((o) => ({ ...o, reliable: !String(o.confidence).startsWith('low') })),
    openPulls: openPulls.map((p) => ({ ...p, green: !p.draft && green(p) })),
    proposals: readProposals(root),
    // npm run groom writes reports/grooming.json; without it, grooming items are simply absent.
    grooming: JSON.parse(read(path.join(root, 'reports/grooming.json')) || '{"cards":[]}').cards,
    repoUrl: `https://github.com/${repoSlug}`,
  });
  return [
    `TRUNCATE keystone.cards, keystone.requirements, keystone.tools, keystone.issues, ${PRODUCT_SET_TABLES.join(', ')};\n`,
    ...Object.entries(rows).map(([table, list]) => insert(table, list)),
    insert('keystone.issues', issues),
    'TRUNCATE keystone.release_outlook, keystone.owner_decisions, keystone.open_pull_requests;\n',
    insert('keystone.release_outlook', outlook),
    insert('keystone.owner_decisions', ownerDecisions),
    insert('keystone.open_pull_requests', openPulls),
    insert(
      'keystone.decision_inbox',
      inbox.map((i) => ({ ...i, seen_at: loadedAt })),
      ' ON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, item = EXCLUDED.item, recommendation = EXCLUDED.recommendation, rationale = EXCLUDED.rationale, source = EXCLUDED.source, link = EXCLUDED.link, priority = EXCLUDED.priority, seen_at = EXCLUDED.seen_at',
    ),
    // A pending item that is no longer pending (decided elsewhere) leaves; decided ones stay as the log.
    `DELETE FROM keystone.decision_inbox WHERE seen_at < ${lit(loadedAt)} AND choice IS NULL;\n`,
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

/** A client file: a generated framework keeps it at its root; the IP's own clients under clients/<name>. */
const clientFile = (repo, client, file) =>
  existsSync(path.join(repo, 'clients', client, file))
    ? path.join(repo, 'clients', client, file)
    : path.join(repo, file);

/** The evidence center (#530, npx keystone evidence): baseline vs now, verdicts and forecasts. */
function clientEvidence(client, reports) {
  const evidence = JSON.parse(read(path.join(reports, 'evidence.json')) || 'null');
  if (!evidence) return [];
  const round = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : null);
  return [
    insert(
      'quality.client_evidence',
      evidence.kpis.map((k) => {
        const next = k.forecast?.reliable ? k.forecast.points[0] : undefined;
        return {
          client,
          kpi: k.key,
          name: k.name,
          baseline: round(k.baseline),
          now: round(k.now),
          change: round(k.change),
          target: k.target,
          better: k.better,
          verdict: k.onTarget === null ? null : k.onTarget ? 'on target' : 'off target',
          confidence: k.confidence,
          next_value: round(next?.value),
          next_low: round(next?.low),
          next_high: round(next?.high),
          to_target: k.toTarget?.reached
            ? 'met'
            : k.toTarget?.steps !== undefined
              ? `about ${k.toTarget.steps}`
              : (k.toTarget?.reason ?? null),
        };
      }),
    ),
    insert(
      'quality.client_forecasts',
      evidence.kpis.flatMap((k) =>
        k.forecast?.reliable
          ? k.forecast.points.map((p) => ({
              client,
              kpi: k.key,
              name: k.name,
              step: p.step,
              value: round(p.value),
              low: round(p.low),
              high: round(p.high),
            }))
          : [],
      ),
    ),
  ];
}

/** Traceability (#554) and manual testing (#553): the chain per requirement, the sprint's manual plan, automation verdicts and sessions. */
function clientTrace(client, reports, repo) {
  const trace = JSON.parse(read(path.join(reports, 'trace.json')) || '{"requirements":[]}');
  const plan = JSON.parse(read(path.join(reports, 'manual-plan.json')) || '{"stories":[]}');
  const sessions = read(clientFile(repo, client, 'manual/sessions.jsonl'))
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  return [
    insert(
      'quality.client_trace',
      trace.requirements.map((r) => ({
        client,
        requirement: r.requirement,
        story: r.story.key,
        title: r.story.title,
        sprint: r.story.sprint,
        development: r.development.length,
        commits: r.development.map((c) => `${c.repo}@${c.sha.slice(0, 7)}`).join(', ') || null,
        verdict: r.testing.verdict,
        criteria: r.testing.criteria,
        automated: r.testing.automated,
        manual: r.testing.manual,
        delivered: r.delivery.map((d) => `${d.env} ${d.at.slice(0, 10)}`).join(', ') || null,
        production: r.production.map((p) => p.key).join(', ') || null,
        gaps: r.gaps.join('; ') || null,
        gap_count: r.gaps.length,
      })),
    ),
    insert(
      'quality.client_manual',
      plan.stories.flatMap((s) =>
        s.charters.map((c) => ({
          client,
          story: s.key,
          title: s.title,
          charter_no: c.id,
          type: c.type,
          level: c.level,
          charter: c.charter,
          owner: c.owner,
          timebox_minutes: c.timeboxMinutes,
        })),
      ),
    ),
    insert(
      'quality.client_automation',
      plan.stories.flatMap((s) =>
        s.criteria.map((c) => ({
          client,
          story: s.key,
          criterion: `${c.id}: ${c.text}`,
          verdict: c.verdict,
          reason: c.reason,
        })),
      ),
    ),
    insert(
      'quality.client_sessions',
      sessions.map((s) => ({
        client,
        at: s.at,
        story: s.story,
        requirement: s.requirement,
        criteria: (s.criteria ?? []).join(', '),
        type: s.type,
        result: s.result,
        tester: s.tester,
        env: s.env,
        notes: s.notes,
      })),
    ),
  ];
}

/** How a client and its portfolio are named on its dashboard, from its profile. */
function clientNames(client, repo) {
  const profile = JSON.parse(read(clientFile(repo, client, 'profile.json')) || '{}');
  const portfolio = /portfolio, ([a-z0-9-]{2,60})/i.exec(profile.summary ?? '')?.[1] ?? `${client}-products`;
  return {
    client,
    display: profile.name ?? client.charAt(0).toUpperCase() + client.slice(1).replaceAll('-', ' '),
    short: portfolio.replace(new RegExp(`^${client}-`), ''),
  };
}

/** The client's KPIs (npm run kpis) with the catalogue's names; a KPI without data says so. */
function clientKpis(client, reports) {
  const catalogue = JSON.parse(read(path.join(root, 'catalogue/kpis.json'))).kpis;
  const computed = JSON.parse(read(path.join(reports, 'kpis.json')) || '{"kpis":[]}').kpis;
  return catalogue.map((k) => {
    const c = computed.find((x) => x.id === k.id);
    const measured = c && typeof c.value === 'number';
    return {
      client,
      id: k.id,
      name: k.name,
      family: k.family,
      value: measured ? c.value : null,
      unit: measured ? c.unit : null,
      detail: c?.detail ?? null,
      target: c?.target ?? k.target,
      owner: c?.owner ?? null,
      measured: measured ? 'measured' : c ? 'targeted, no data yet' : 'not measured for this client',
    };
  });
}

/** The capabilities (modules) and adapters a client selected, with their version and lifecycle. */
function clientModules(client, repo) {
  const selected = JSON.parse(
    read(clientFile(repo, client, 'keystone.json')) || '{"modules":[],"adapters":[]}',
  );
  const manifest = (m) => {
    const t = read(path.join(root, 'src/modules', m, 'module.ts'));
    const field = (n) => new RegExp(`${n}: '([^']{1,300})'`).exec(t)?.[1] ?? null;
    return { version: field('version'), status: field('status'), description: field('description') };
  };
  return [
    ...(selected.modules ?? []).map((m) => ({
      client,
      module: m,
      kind: 'capability module',
      ...manifest(m),
    })),
    ...(selected.adapters ?? []).map((a) => ({
      client,
      module: a,
      kind: 'adapter',
      version: null,
      status: 'built',
      description: null,
    })),
  ];
}

/** The type of test a project runs, in the words a QA lead uses. */
function testTypeOf(project) {
  const name = project.replace(/-isolated$/, '');
  if (name.startsWith('web-')) return 'UI web';
  if (name.startsWith('mobile-native')) return 'UI native mobile';
  if (name.startsWith('mobile-') || name.startsWith('cloud-')) return 'UI mobile web';
  if (name === 'api' || name.startsWith('api-')) return 'API';
  if (name === 'perf') return 'Performance';
  if (name === 'security') return 'Security';
  return name;
}

/**
 * Inside the box (#557): for every level, type and technique in catalogue/test-dimensions.json,
 * the client's evidence in its latest run — cases, passed, reproducing known defects — and a
 * status: evidenced, available but not used, planned (card), or outside what Keystone sees.
 */
function clientDimensions(client, latest, defectOf) {
  const all = (latest?.suites ?? []).flatMap((s) =>
    s.cases.map((c) => ({ ...c, testType: testTypeOf(s.id.split(':')[0]) })),
  );
  return JSON.parse(read(path.join(root, 'catalogue/test-dimensions.json'))).dimensions.map((d) => {
    const e = d.evidence ?? {};
    const title = e.title ? new RegExp(e.title, 'i') : null;
    const hits = all.filter(
      (c) =>
        (e.tags ?? []).some((t) => c.tags.includes(t)) ||
        (e.tagPrefix && c.tags.some((t) => t.startsWith(e.tagPrefix))) ||
        (e.testTypes ?? []).includes(c.testType) ||
        (title && title.test(c.title)),
    );
    const status = hits.length
      ? 'evidenced'
      : e.scope
        ? 'outside what Keystone sees'
        : d.keystone === 'planned'
          ? 'planned'
          : 'available, not used yet';
    const note = hits.length
      ? null
      : (e.scope ?? (d.card ? `card ${d.card}` : 'ask for it in the next sprint'));
    return {
      client,
      dimension: d.dimension,
      id: d.id,
      name: d.name,
      standard: d.standard,
      rules: d.rules.join(', '),
      keystone: d.keystone,
      card: d.card ?? null,
      cases: hits.length,
      passed: hits.filter((c) => c.status === 'passed').length,
      known_defects: hits.filter((c) => c.status !== 'passed' && defectOf(c.title)).length,
      status,
      note,
    };
  });
}

function clientSql(client, repo) {
  const reports = path.join(repo, 'reports');
  const systems =
    JSON.parse(read(clientFile(repo, client, 'profile.json')) || '{"systems":[]}').systems ?? [];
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
  // The latest results count only when they are this client's run.
  const results = JSON.parse(read(path.join(reports, 'keystone-results.json')) || 'null');
  const latest = results?.client === client ? results : null;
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
          test_type: testTypeOf(project),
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
  const ledger = JSON.parse(read(clientFile(repo, client, 'defects.json')) || '{"defects":[]}').defects;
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
      ? // The dashboards show the client's latest run: earlier runs' cases leave (their counts stay in quality.runs).
        `DELETE FROM quality.case_results WHERE client = ${lit(client)};\nDELETE FROM quality.metrics WHERE client = ${lit(client)};\n`
      : '',
    insert('quality.case_results', cases),
    insert('quality.metrics', metrics),
    `DELETE FROM quality.defects WHERE client = ${lit(client)};\n`,
    insert(
      'quality.clients',
      [clientNames(client, repo)],
      ' ON CONFLICT (client) DO UPDATE SET display = EXCLUDED.display, short = EXCLUDED.short',
    ),
    `DELETE FROM quality.client_kpis WHERE client = ${lit(client)};\nDELETE FROM quality.client_modules WHERE client = ${lit(client)};\n`,
    insert('quality.client_kpis', clientKpis(client, reports)),
    `DELETE FROM quality.client_evidence WHERE client = ${lit(client)};\nDELETE FROM quality.client_forecasts WHERE client = ${lit(client)};\n`,
    ...clientEvidence(client, reports),
    ['client_trace', 'client_manual', 'client_automation', 'client_sessions']
      .map((t) => `DELETE FROM quality.${t} WHERE client = ${lit(client)};\n`)
      .join(''),
    ...clientTrace(client, reports, repo),
    `DELETE FROM quality.client_dimensions WHERE client = ${lit(client)};\n`,
    insert('quality.client_dimensions', clientDimensions(client, latest, defectOf)),
    insert('quality.client_modules', clientModules(client, repo)),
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
  // Wait until Metabase knows every table and view the dashboards use (sync is asynchronous).
  const tablesOf = async () => (await mb('GET', `/database/${db}/metadata`, undefined, s)).tables;
  let tables = await tablesOf();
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
  const needs = () => {
    try {
      dashboards({ table, field, db });
      return null;
    } catch (e) {
      // A new table, or a new column on a view, appears only after Metabase's next sync.
      if (!/does not see|no column/.test(String(e.message))) throw e;
      return e.message;
    }
  };
  for (let i = 0; i < 90 && needs(); i++) {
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
  // Write-back (#556): the owner records a decision on an inbox row with a Metabase action; the
  // choice lands in keystone.decision_inbox and `npm run insights -- apply` carries it out.
  await mb('PUT', `/database/${db}`, { settings: { 'database-enable-actions': true } }, s);
  const inboxModel = await mb(
    'POST',
    '/card',
    {
      name: 'Decision inbox',
      type: 'model',
      collection_id: collection.id,
      display: 'table',
      dataset_query: {
        database: db,
        type: 'query',
        query: { 'source-table': table('keystone', 'decision_inbox').id },
      },
      visualization_settings: {},
    },
    s,
  );
  const tag = (name, display, required) => ({
    id: name,
    name,
    'display-name': display,
    type: 'text',
    required,
  });
  const recordDecision = await mb(
    'POST',
    '/action',
    {
      name: 'Record a decision',
      type: 'query',
      model_id: inboxModel.id,
      database_id: db,
      dataset_query: {
        database: db,
        type: 'native',
        native: {
          query:
            'UPDATE keystone.decision_inbox SET choice = {{choice}}, decided_at = now(), applied_at = NULL, applied_result = NULL [[, note = {{note}}]] WHERE id = {{id}}',
          'template-tags': {
            id: tag('id', 'Item (click a row in the inbox)', true),
            choice: tag('choice', 'Decision', true),
            note: tag('note', 'Note (optional; for a release date, the date YYYY-MM-DD)', false),
          },
        },
      },
      parameters: ['id', 'choice', 'note'].map((n) => ({
        id: n,
        slug: n,
        name: n,
        type: 'string/=',
        target: ['variable', ['template-tag', n]],
      })),
      visualization_settings: {
        name: 'Record a decision',
        description:
          'Accept, drop, defer, merge, set a date or decide; Keystone applies it and logs the result.',
        fields: {
          choice: {
            id: 'choice',
            fieldType: 'string',
            inputType: 'select',
            valueOptions: ['accept', 'drop', 'defer', 'merge', 'set date', 'decide', 'recapture', 'review'],
            hidden: false,
            required: true,
          },
          note: { id: 'note', fieldType: 'string', inputType: 'text', hidden: false, required: false },
          id: { id: 'id', fieldType: 'string', inputType: 'string', hidden: false, required: true },
        },
      },
    },
    s,
  );
  const actions = { 'record-decision': recordDecision.id };
  const urls = [];
  const made = new Map();
  const clients = JSON.parse(
    psql(
      "\\pset format unaligned\n\\pset tuples_only on\nSELECT coalesce(json_agg(c ORDER BY client), '[]') FROM quality.clients c;\n",
    ).trim() || '[]',
  );
  for (const dash of dashboards({ table, field, db, ...(clients.length ? { clients } : {}) })) {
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
      if (card.action) {
        dashcards.push({
          id: -(i + 1),
          ...(card.tab ? { dashboard_tab_id: card.tab } : {}),
          action_id: actions[card.action],
          card_id: null,
          row: card.row,
          col: card.col,
          size_x: card.w,
          size_y: card.h,
          parameter_mappings: (card.filters ?? []).map(([parameter_id, variable]) => ({
            parameter_id,
            target: ['variable', ['template-tag', variable]],
          })),
          visualization_settings: {
            actionDisplayType: 'button',
            'button.label': card.name,
            'button.variant': 'primary',
            virtual_card: {
              name: null,
              display: 'action',
              visualization_settings: {},
              dataset_query: {},
              archived: false,
            },
          },
        });
        continue;
      }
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
          : (card.dashSettings ?? {}),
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

// ---- applying the owner's decisions (#556) ---------------------------------------------------

async function apply(confirmed) {
  const pending = JSON.parse(
    psql(
      "\\pset format unaligned\n\\pset tuples_only on\nSELECT coalesce(json_agg(d), '[]') FROM (SELECT id, kind, item, choice, note, rationale FROM keystone.decision_inbox WHERE choice IS NOT NULL AND applied_at IS NULL ORDER BY decided_at) d;\n",
    ).trim() || '[]',
  );
  if (!pending.length) return console.log('insights: no recorded decisions to apply');
  for (const d of pending) {
    const step = planDecision(d, repoSlug);
    if (!confirmed) {
      console.log(`would ${step.say}`);
      continue;
    }
    let result;
    try {
      if (step.needsGreen) {
        const sha = gh(`repos/${repoSlug}/pulls/${step.needsGreen}`).head.sha;
        const runs = gh(`repos/${repoSlug}/commits/${sha}/check-runs?per_page=50`).check_runs;
        if (
          !runs.length ||
          !runs.every(
            (r) => r.status === 'completed' && ['success', 'skipped', 'neutral'].includes(r.conclusion),
          )
        )
          throw new Error('checks are not green; not merged');
      }
      if (step.milestone) {
        const m = gh(`repos/${repoSlug}/milestones?state=open&per_page=100`).find((x) =>
          x.title.includes(`(${step.milestone.release})`),
        );
        if (!m) throw new Error(`no open milestone for ${step.milestone.release}`);
        run(
          'gh',
          [
            'api',
            '-X',
            'PATCH',
            `repos/${repoSlug}/milestones/${m.number}`,
            '-f',
            `due_on=${step.milestone.due}`,
          ],
          { stdio: ['ignore', 'ignore', 'pipe'] },
        );
      }
      for (const [cmd, args] of step.run) run(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      result = `done: ${step.say}`;
    } catch (e) {
      result = `not applied: ${String(e.message).split('\n')[0].slice(0, 200)}`;
    }
    psql(
      `UPDATE keystone.decision_inbox SET applied_at = now(), applied_result = ${lit(result)} WHERE id = ${lit(d.id)};\n`,
    );
    console.log(result);
  }
  if (!confirmed) console.log('insights: run again with --yes to apply');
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
  psql(pullDetailsSql());
  psql(codeQualitySql());
  psql(VIEWS);
  const client = opt('client');
  if (client) psql(clientSql(client, path.resolve(opt('repo') ?? path.join(root, 'clients', client))));
  const count = psql(
    `\\pset format unaligned\n\\pset tuples_only on\nSELECT (SELECT count(*) FROM quality.runs WHERE client = ${lit(client)}) || ' runs, ' || (SELECT count(*) FROM quality.case_results WHERE client = ${lit(client)}) || ' case results, ' || (SELECT count(*) FROM quality.defects WHERE client = ${lit(client)}) || ' defects';\n`,
  );
  console.log(`insights: Keystone loaded${client ? `; ${client}: ${count.trim()}` : ''}`);
} else if (command === 'apply') {
  await apply(argv.includes('--yes'));
} else if (command === 'provision') {
  await provision();
} else if (command === 'down') {
  run('docker', [...COMPOSE, 'down'], { env: dbEnv(), stdio: 'inherit' });
} else {
  console.error(
    'Usage: npm run insights -- up | load [--client <name> --repo <path>] | provision | apply [--yes] | down',
  );
  process.exit(1);
}
