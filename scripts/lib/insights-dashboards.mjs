/**
 * The insights dashboards as code (#530, #542): Metabase questions on the insights tables, so
 * every chart drills through to the rows behind it. Layout: 24 columns; past (trends), present
 * (latest state) and future (plan, trend lines) on one page each.
 */
export function dashboards({
  table,
  field,
  clients = [{ client: 'acme', display: 'Acme', short: 'forge' }],
}) {
  // Client tables carry a client column: each client dashboard filters every query to its client.
  const clientField = new Map();
  const q = (schema, name) => {
    const t = table(schema, name);
    const f = (column, unit) => [
      'field',
      field(schema, name, column),
      unit ? { 'temporal-unit': unit } : null,
    ];
    if (schema === 'quality' && t.fields?.some((x) => x.name === 'client'))
      clientField.set(t.id, field(schema, name, 'client'));
    return { id: t.id, f };
  };
  const clientName = (c) => `${c.display} · ${c.short} portfolio QA health`;
  const clientLinks = clients
    .map((c) => `[${c.display} · ${c.short} portfolio]({{dashboard:${clientName(c)}}})`)
    .join(', ');
  const cases = q('quality', 'case_results');
  const runs = q('quality', 'runs');
  const defects = q('quality', 'defects');
  const metrics = q('quality', 'metrics');
  const prs = q('keystone', 'pull_requests');
  const ci = q('keystone', 'ci_runs');
  const cards = q('keystone', 'cards');
  const reqs = q('keystone', 'requirements');
  const tools = q('keystone', 'tools');
  const releases = q('keystone', 'releases');
  const docs = q('keystone', 'documents');
  const snaps = q('keystone', 'snapshots');

  const count = (t, breakout = [], filter) => ({
    'source-table': t.id,
    aggregation: [['count']],
    ...(breakout.length ? { breakout } : {}),
    ...(filter ? { filter } : {}),
  });
  const stacked = (dimensions) => ({
    'stackable.stack_type': 'stacked',
    'graph.dimensions': dimensions,
    'graph.metrics': ['count'],
  });
  const product = { id: 'product', name: 'Product', slug: 'product', type: 'string/=', sectionId: 'string' };
  const domain = { id: 'domain', name: 'Domain', slug: 'domain', type: 'string/=', sectionId: 'string' };
  const milestone = {
    id: 'milestone',
    name: 'Release',
    slug: 'milestone',
    type: 'string/=',
    sectionId: 'string',
  };
  const open = ['!=', defects.f('state'), 'closed', 'rejected', 'confirmed'];

  const acme = {
    name: 'Acme · forge portfolio QA health',
    description:
      'Quality health of the acme-forge portfolio: latest results per product and domain, defects with their tickets, run history and trend. Filter by product or domain; click any bar to see the cases behind it.',
    parameters: [product, domain],
    cards: [
      {
        text: '# Acme · forge portfolio\nPresent: the latest run per product · Past: every run since the first · Future: the trend line. Click through any chart to the cases, defects or tickets behind it.',
        row: 0,
        col: 0,
        w: 24,
        h: 3,
      },
      {
        name: 'Cases in the latest run',
        display: 'scalar',
        query: count(cases),
        row: 3,
        col: 0,
        w: 6,
        h: 3,
        filters: [
          ['product', cases.f('product')],
          ['domain', cases.f('domain')],
        ],
      },
      {
        name: 'Failing unexpectedly',
        display: 'scalar',
        query: count(cases, [], ['=', cases.f('outcome'), 'failed']),
        row: 3,
        col: 6,
        w: 6,
        h: 3,
        filters: [
          ['product', cases.f('product')],
          ['domain', cases.f('domain')],
        ],
      },
      {
        name: 'Known defects reproduced',
        display: 'scalar',
        query: count(cases, [], ['=', cases.f('outcome'), 'known defect']),
        row: 3,
        col: 12,
        w: 6,
        h: 3,
        filters: [
          ['product', cases.f('product')],
          ['domain', cases.f('domain')],
        ],
      },
      {
        name: 'Open defects',
        display: 'scalar',
        query: count(defects, [], open),
        row: 3,
        col: 18,
        w: 6,
        h: 3,
        filters: [['product', defects.f('product')]],
      },
      {
        name: 'Results by product',
        display: 'bar',
        query: count(cases, [cases.f('product'), cases.f('outcome')]),
        settings: stacked(['product', 'outcome']),
        row: 6,
        col: 0,
        w: 12,
        h: 7,
        filters: [
          ['product', cases.f('product')],
          ['domain', cases.f('domain')],
        ],
      },
      {
        name: 'Results by domain',
        display: 'bar',
        query: count(cases, [cases.f('domain'), cases.f('outcome')]),
        settings: stacked(['domain', 'outcome']),
        row: 6,
        col: 12,
        w: 12,
        h: 7,
        filters: [
          ['product', cases.f('product')],
          ['domain', cases.f('domain')],
        ],
      },
      {
        name: 'Runs over time: passed and failed (with trend)',
        display: 'line',
        query: {
          'source-table': runs.id,
          aggregation: [
            ['sum', runs.f('passed')],
            ['sum', runs.f('failed')],
          ],
          breakout: [runs.f('started_at', 'hour')],
        },
        settings: { 'graph.show_trendline': true },
        row: 13,
        col: 0,
        w: 16,
        h: 7,
      },
      {
        name: 'Run outcomes',
        display: 'pie',
        query: count(runs, [runs.f('status')]),
        settings: { 'pie.dimension': 'status' },
        row: 13,
        col: 16,
        w: 8,
        h: 7,
      },
      {
        name: 'Defects by severity',
        display: 'pie',
        query: count(defects, [defects.f('severity')]),
        settings: { 'pie.dimension': 'severity' },
        row: 20,
        col: 0,
        w: 8,
        h: 7,
        filters: [['product', defects.f('product')]],
      },
      {
        name: 'Defects by product and verdict',
        display: 'bar',
        query: count(defects, [defects.f('product'), defects.f('verdict')]),
        settings: stacked(['product', 'verdict']),
        row: 20,
        col: 8,
        w: 16,
        h: 7,
        filters: [['product', defects.f('product')]],
      },
      {
        name: 'Defects, traced to their tickets',
        display: 'table',
        query: {
          'source-table': defects.id,
          fields: ['id', 'title', 'product', 'severity', 'state', 'verdict', 'ticket', 'ticket_url'].map(
            (c) => defects.f(c),
          ),
        },
        settings: { column_settings: { '["name","ticket_url"]': { view_as: 'link' } } },
        row: 27,
        col: 0,
        w: 24,
        h: 8,
        filters: [['product', defects.f('product')]],
      },
      {
        name: 'Known defects and new failures, case by case',
        display: 'table',
        query: {
          'source-table': cases.id,
          fields: ['product', 'domain', 'title', 'outcome', 'bug', 'failure'].map((c) => cases.f(c)),
          filter: ['!=', cases.f('outcome'), 'passed', 'skipped'],
        },
        row: 35,
        col: 0,
        w: 24,
        h: 8,
        filters: [
          ['product', cases.f('product')],
          ['domain', cases.f('domain')],
        ],
      },
      {
        name: 'Measurements against their budgets',
        display: 'table',
        query: {
          'source-table': metrics.id,
          fields: ['product', 'case_title', 'name', 'value', 'unit', 'budget_max', 'over_budget'].map((c) =>
            metrics.f(c),
          ),
        },
        row: 43,
        col: 0,
        w: 24,
        h: 8,
        filters: [['product', metrics.f('product')]],
      },
    ],
  };

  // Keystone 360 (#542, #551): the product set as data, one tab per part of the product book.
  const issues = q('keystone', 'issues');
  const flowView = q('keystone', 'card_flow');
  const rules = q('keystone', 'rules');
  const ruleStd = q('keystone', 'rule_standards');
  const stds = q('keystone', 'standards');
  const kpis = q('keystone', 'kpis');
  const caps = q('keystone', 'capabilities');
  const branches = q('keystone', 'branches');
  const stacks = q('keystone', 'integrations');
  const comps = q('keystone', 'components');
  const know = q('keystone', 'knowledge');
  const mentions = q('keystone', 'knowledge_mentions');
  const chapters = q('keystone', 'book_chapters');
  const group = {
    id: 'group',
    name: 'Capability group',
    slug: 'group',
    type: 'string/=',
    sectionId: 'string',
  };
  const rel = (t) => [['milestone', t.f('release')]];
  const grid = (name, t, columns, extra = {}, w = 24, h = 8) => ({
    name,
    display: 'table',
    query: { 'source-table': t.id, fields: columns.map((c) => t.f(c)), ...extra },
    w,
    h,
  });
  const bar = (name, t, dims, w = 12, h = 7) => ({
    name,
    display: 'bar',
    query: count(
      t,
      dims.map((d) => t.f(d)),
    ),
    settings: dims.length > 1 ? stacked(dims) : {},
    w,
    h,
  });
  const pie = (name, t, dim, w = 8, h = 7) => ({
    name,
    display: 'pie',
    query: count(t, [t.f(dim)]),
    settings: { 'pie.dimension': dim },
    w,
    h,
  });
  const header = (text, h = 3) => ({ text, w: 24, h });
  const score = q('keystone', 'scorecard');
  const verdictColours = [
    ['On target', '#84BB4C'],
    ['Attention', '#F9CF48'],
    ['Information', '#98D9D9'],
    ['Owner decision', '#DCDFE0'],
    ['Not measured', '#DCDFE0'],
  ].map(([value, color]) => ({
    columns: ['verdict'],
    type: 'single',
    operator: '=',
    value,
    color,
    highlight_row: false,
  }));

  // Keystone 360, decision first (#551): the first screen says what to decide now and whether
  // Keystone is on target; each further tab answers one question, down to the rows.
  const kpi = q('keystone', 'kpi_now');
  const weekly = q('keystone', 'weekly_flow');
  const oldest = q('keystone', 'oldest_open_cards');
  const prWeek = q('keystone', 'pr_daily');
  const prSize = q('keystone', 'pr_size');
  const openAge = q('keystone', 'open_pr_age');
  const codeQ = q('keystone', 'code_quality');
  const hotspots = q('keystone', 'code_hotspots');
  const capScore = q('keystone', 'capability_scorecard');
  const ruleSources = q('keystone', 'rule_sources');
  const inbox = q('keystone', 'decision_inbox');
  const kindParam = {
    id: 'kind',
    name: 'Decision kind',
    slug: 'kind',
    type: 'string/=',
    sectionId: 'string',
  };
  const itemParam = { id: 'item', name: 'Item', slug: 'item', type: 'string/=', sectionId: 'string' };
  /** Clicking a cell in `column` sets dashboard filter `parameter` to the row's `source` value. */
  const clickTo = (column, source, parameter) => ({
    column_settings: {
      [`["name","${column}"]`]: {
        click_behavior: {
          type: 'crossfilter',
          parameterMapping: {
            [parameter]: {
              id: parameter,
              source: { type: 'column', id: source, name: source },
              target: { type: 'parameter', id: parameter },
            },
          },
        },
      },
    },
  });
  const decisions = q('keystone', 'decisions');
  const burn = q('keystone', 'burnup');
  const ciDaily = q('keystone', 'ci_daily');
  const health = q('quality', 'product_health');
  const tile = (name, column, display, settings = {}) => ({
    name,
    display,
    query: { 'source-table': kpi.id, aggregation: [['max', kpi.f(column)]] },
    settings,
    w: 4,
    h: 4,
  });
  // A progress bar against the target reads at a glance; green targets are gates, blue are growth.
  const goal = (target, color = '#84BB4C') => ({ 'progress.goal': target, 'progress.color': color });
  const priorityColours = [
    ['P1', '#ED6E6E'],
    ['P2', '#F9CF48'],
    ['P3', '#98D9D9'],
  ].map(([value, color]) => ({
    columns: ['priority'],
    type: 'single',
    operator: '=',
    value,
    color,
    highlight_row: false,
  }));
  const releaseOrder = "ORDER BY string_to_array(release, '.')::int[]";

  const keystone = {
    name: 'Keystone 360',
    description:
      'Decision cockpit for the Keystone IP: what to decide now, whether quality and delivery are on target, the release outlook with its confidence, then one tab per question down to the rows.',
    parameters: [milestone, group, kindParam, itemParam],
    tabs: [
      {
        name: 'Decide',
        cards: [
          header(
            `# Keystone 360 · decide\n**Decisions now** are ranked P1 (act today) to P3 (plan), each with its evidence and owner. Green bars are gates against their goal; blue bars are growth towards the full scope. The release outlook shows its confidence: a date is only given when there is enough history to trust it. Client view: ${clientLinks}.`,
            3,
          ),
          tile('Claims proven, % (goal 100)', 'proof_percent', 'progress', goal(100)),
          tile('CI success 7 days, % (goal 90)', 'ci_success_percent', 'progress', goal(90)),
          tile('Rules automated, % (goal 80)', 'rules_automated_percent', 'progress', goal(80)),
          tile('SRS built, %', 'built_percent', 'progress', goal(100, '#509EE3')),
          tile('Capability coverage, %', 'capability_coverage_percent', 'progress', goal(100, '#509EE3')),
          tile('Sonar issues', 'sonar_issues', 'scalar'),
          {
            name: 'Decisions now',
            display: 'table',
            query: {
              'source-table': decisions.id,
              fields: ['priority', 'decision', 'evidence', 'owner', 'kind'].map((c) => decisions.f(c)),
              'order-by': [['asc', decisions.f('priority')]],
            },
            settings: {
              'table.column_formatting': priorityColours,
              'table.column_widths': [60, 420, 560, 110, 140],
            },
            // Clicking a decision opens its items in the inbox below (filters the inbox by kind).
            dashSettings: clickTo('decision', 'kind', 'kind'),
            w: 24,
            h: 7,
          },
          header(
            '### Decision inbox\n1. Click a row in **Decisions now** (or pick a kind above) to list its items. 2. Click an item to select it; **Link** opens its detail. 3. Press **Record a decision**: choose accept, drop, defer, merge, set date or decide, with a note. Keystone applies recorded decisions to the board (`npm run insights -- apply`) and logs the result in the last columns.',
            3,
          ),
          {
            name: 'Items to decide (and the log of decisions)',
            display: 'table',
            query: {
              'source-table': inbox.id,
              fields: [
                'priority',
                'kind',
                'item',
                'recommendation',
                'rationale',
                'link',
                'choice',
                'note',
                'decided_at',
                'applied_result',
                'id',
              ].map((c) => inbox.f(c)),
              'order-by': [
                ['asc', inbox.f('priority')],
                ['asc', inbox.f('kind')],
              ],
            },
            settings: {
              'table.column_formatting': priorityColours,
              column_settings: { '["name","link"]': { view_as: 'link', link_text: 'open' } },
            },
            dashSettings: clickTo('item', 'id', 'item'),
            filters: [
              ['kind', inbox.f('kind')],
              ['item', inbox.f('id')],
            ],
            w: 24,
            h: 9,
          },
          { action: 'record-decision', name: 'Record a decision', w: 6, h: 2, filters: [['item', 'id']] },
          header(
            '_Select one item first: the button records the decision for the item chosen in the Item filter._',
            2,
          ),
          {
            name: 'Release outlook (Monte Carlo on delivered cards)',
            display: 'table',
            sql: `SELECT release AS "Release", open AS "Open cards", on_hold AS "On hold", CASE WHEN confidence LIKE 'low%' THEN 'not reliable yet' ELSE p50::text END AS "50% by", CASE WHEN confidence LIKE 'low%' THEN 'not reliable yet' ELSE p85::text END AS "85% by", recent_cards_per_day AS "Recent pace (cards a day)", confidence AS "Confidence" FROM keystone.release_outlook WHERE open > 0 ${releaseOrder}`,
            w: 14,
            h: 6,
          },
          {
            name: 'Open cards per release',
            display: 'bar',
            sql: `SELECT release, open - on_hold AS open, on_hold FROM keystone.release_outlook WHERE open > 0 ${releaseOrder}`,
            settings: {
              'stackable.stack_type': 'stacked',
              'graph.dimensions': ['release'],
              'graph.metrics': ['open', 'on_hold'],
            },
            w: 10,
            h: 6,
          },
          {
            name: 'Burn-up: scope against completed cards',
            display: 'line',
            query: {
              'source-table': burn.id,
              aggregation: [
                ['sum', burn.f('scope')],
                ['sum', burn.f('completed')],
              ],
              breakout: [burn.f('day', 'day')],
            },
            w: 12,
            h: 6,
          },
          {
            name: 'Open cards today vs yesterday',
            display: 'smartscalar',
            query: {
              'source-table': flowView.id,
              aggregation: [['sum', flowView.f('open_cards')]],
              breakout: [flowView.f('day', 'day')],
            },
            // More open cards is worse: a rise shows red.
            settings: { 'scalar.switch_positive_negative': true },
            w: 6,
            h: 6,
          },
          {
            name: 'CI success today vs yesterday, %',
            display: 'smartscalar',
            query: {
              'source-table': ciDaily.id,
              aggregation: [['avg', ciDaily.f('success_percent')]],
              breakout: [ciDaily.f('day', 'day')],
            },
            w: 6,
            h: 6,
          },
          {
            name: 'Scorecard: each measure against its target',
            display: 'table',
            query: {
              'source-table': score.id,
              fields: ['area', 'measure', 'value', 'target', 'verdict', 'detail'].map((c) => score.f(c)),
              'order-by': [['asc', score.f('position')]],
            },
            settings: { 'table.column_formatting': verdictColours },
            w: 24,
            h: 11,
          },
        ],
      },
      {
        name: 'Delivery and plan',
        cards: [
          header(
            '## Are we delivering, and when will each release land?\nScope and completion per day and per week, cycle time, work in progress, the oldest open cards, the plan per release, and how pull requests and CI flow. Filter by release.',
          ),
          {
            name: 'Open cards',
            display: 'scalar',
            query: count(issues, [], ['=', issues.f('state'), 'open']),
            w: 6,
            h: 3,
          },
          {
            name: 'Completed, last 7 days',
            display: 'scalar',
            query: count(
              issues,
              [],
              [
                'and',
                ['=', issues.f('state_reason'), 'completed'],
                ['time-interval', issues.f('closed_at'), -7, 'day'],
              ],
            ),
            w: 6,
            h: 3,
          },
          {
            name: 'Created, last 7 days',
            display: 'scalar',
            query: count(issues, [], ['time-interval', issues.f('created_at'), -7, 'day']),
            w: 6,
            h: 3,
          },
          {
            name: 'Median cycle time, days (open to done)',
            display: 'scalar',
            sql: "SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM closed_at - created_at) / 86400))::numeric, 1) FROM keystone.issues WHERE state_reason = 'completed' AND closed_at - created_at >= interval '10 minutes'",
            w: 6,
            h: 3,
          },
          {
            name: 'Created vs completed by week',
            display: 'bar',
            query: {
              'source-table': weekly.id,
              aggregation: [
                ['sum', weekly.f('created')],
                ['sum', weekly.f('completed')],
              ],
              breakout: [weekly.f('week', 'week')],
            },
            w: 12,
            h: 6,
          },
          {
            name: 'Median cycle time by week, days',
            display: 'line',
            query: {
              'source-table': weekly.id,
              aggregation: [['max', weekly.f('median_cycle_days')]],
              breakout: [weekly.f('week', 'week')],
            },
            w: 12,
            h: 6,
          },
          {
            ...bar('Work in progress by status', cards, ['status'], 8, 6),
            query: count(cards, [cards.f('status')], ['!=', cards.f('status'), 'Done']),
            filters: rel(cards),
          },
          {
            ...pie('Completed cards by area', issues, 'area', 8, 6),
            query: count(issues, [issues.f('area')], ['=', issues.f('state_reason'), 'completed']),
          },
          grid(
            'Oldest open cards',
            oldest,
            ['number', 'title', 'age_days', 'milestone', 'type', 'area'],
            { 'order-by': [['desc', oldest.f('age_days')]], limit: 15 },
            8,
            6,
          ),
          {
            name: 'Cards opened and completed per day',
            display: 'bar',
            query: {
              'source-table': flowView.id,
              aggregation: [
                ['sum', flowView.f('opened')],
                ['sum', flowView.f('completed')],
              ],
              breakout: [flowView.f('day', 'day')],
            },
            w: 12,
            h: 7,
          },
          { ...bar('Cards by release and status', cards, ['release', 'status']), filters: rel(cards) },
          {
            name: 'Merged pull requests per day (with trend)',
            display: 'line',
            query: count(prs, [prs.f('merged_at', 'day')]),
            settings: { 'graph.show_trendline': true },
            w: 8,
            h: 7,
          },
          {
            name: 'Open-to-merge time, median minutes per day',
            display: 'line',
            query: {
              'source-table': prs.id,
              aggregation: [['median', prs.f('open_minutes')]],
              breakout: [prs.f('merged_at', 'day')],
            },
            w: 8,
            h: 7,
          },
          {
            name: 'CI runs by day and outcome',
            display: 'bar',
            query: count(ci, [ci.f('created_at', 'day'), ci.f('conclusion')]),
            settings: stacked(['created_at', 'conclusion']),
            w: 8,
            h: 7,
          },
          { ...pie('Cards by type', issues, 'type'), w: 12 },
          { ...pie('Cards by area', issues, 'area'), w: 12 },
          {
            ...grid('Cards', cards, ['number', 'title', 'status', 'release', 'track', 'type']),
            filters: rel(cards),
          },
          grid(
            'Releases',
            releases,
            ['tag', 'released_at'],
            { 'order-by': [['desc', releases.f('released_at')]] },
            8,
          ),
          grid(
            'Merged pull requests',
            prs,
            ['number', 'title', 'kind', 'merged_at', 'open_minutes'],
            { 'order-by': [['desc', prs.f('merged_at')]] },
            16,
          ),
        ],
      },
      {
        name: 'Code review and simplicity',
        cards: [
          header(
            '## Is code reviewed, and is it staying simple?\nPull request cycle (median and p90, open to merge), how many were reviewed and how fast, open pull requests by age with the stale ones, merges per week, pull request size, and code simplicity from SonarQube Cloud: complexity, cognitive complexity, duplication, smells and the most complex files.',
          ),
          {
            name: 'Pull requests reviewed, %',
            display: 'scalar',
            sql: 'SELECT round(100.0 * count(*) FILTER (WHERE reviews > 0) / nullif(count(*) FILTER (WHERE reviews IS NOT NULL), 0)) FROM keystone.pull_requests',
            w: 6,
            h: 3,
          },
          {
            name: 'Median open to merge, minutes',
            display: 'scalar',
            sql: 'SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY open_minutes))::numeric) FROM keystone.pull_requests',
            w: 6,
            h: 3,
          },
          {
            name: 'Cognitive complexity per 1,000 lines',
            display: 'scalar',
            sql: 'SELECT round(1000.0 * cognitive_complexity / nullif(ncloc, 0), 1) FROM keystone.code_quality ORDER BY taken_at DESC LIMIT 1',
            w: 6,
            h: 3,
          },
          {
            name: 'Duplicated lines, %',
            display: 'scalar',
            sql: 'SELECT duplicated_lines_density FROM keystone.code_quality ORDER BY taken_at DESC LIMIT 1',
            w: 6,
            h: 3,
          },
          {
            name: 'Pull request cycle by day: median and p90 minutes, open to merge',
            display: 'line',
            query: {
              'source-table': prWeek.id,
              aggregation: [
                ['max', prWeek.f('median_open_minutes')],
                ['max', prWeek.f('p90_open_minutes')],
              ],
              breakout: [prWeek.f('day', 'day')],
            },
            w: 12,
            h: 6,
          },
          {
            name: 'Reviewed share, % (and hours to first review), by day',
            display: 'bar',
            query: {
              'source-table': prWeek.id,
              aggregation: [
                ['max', prWeek.f('reviewed_percent')],
                ['max', prWeek.f('median_hours_to_first_review')],
              ],
              breakout: [prWeek.f('day', 'day')],
            },
            w: 12,
            h: 6,
          },
          {
            ...bar('Merges per week by kind', prs, ['merged_at', 'kind'], 12, 6),
            query: count(prs, [prs.f('merged_at', 'week'), prs.f('kind')]),
          },
          { ...bar('Pull request size (lines changed)', prSize, ['size'], 12, 6) },
          { ...bar('Open pull requests by age', openAge, ['age_band'], 8, 6) },
          grid(
            'Stale and open pull requests',
            openAge,
            ['number', 'title', 'age_days', 'age_band', 'draft'],
            { 'order-by': [['desc', openAge.f('age_days')]] },
            16,
            6,
          ),
          {
            name: 'Code size and complexity per snapshot',
            display: 'line',
            query: {
              'source-table': codeQ.id,
              aggregation: [
                ['max', codeQ.f('ncloc')],
                ['max', codeQ.f('complexity')],
                ['max', codeQ.f('cognitive_complexity')],
              ],
              breakout: [codeQ.f('taken_at', 'day')],
            },
            w: 12,
            h: 6,
          },
          grid(
            'Code health now (SonarQube Cloud)',
            codeQ,
            [
              'taken_at',
              'ncloc',
              'complexity',
              'cognitive_complexity',
              'duplicated_lines_density',
              'code_smells',
              'bugs',
              'vulnerabilities',
              'debt_minutes',
            ],
            { 'order-by': [['desc', codeQ.f('taken_at')]], limit: 1 },
            12,
            6,
          ),
          grid(
            'Most complex files: simplify first',
            hotspots,
            ['path', 'cognitive_complexity', 'complexity', 'ncloc'],
            { 'order-by': [['desc', hotspots.f('cognitive_complexity')]] },
            24,
            8,
          ),
          grid(
            'Largest pull requests',
            prSize,
            ['number', 'title', 'size', 'additions', 'deletions', 'changed_files', 'reviews', 'merged_at'],
            { 'order-by': [['desc', prSize.f('additions')]], limit: 20 },
            24,
            7,
          ),
        ],
      },
      {
        name: 'Quality and proof',
        cards: [
          header(
            '## Is what Keystone claims proven?\nEvery SRS requirement is **Proven by tests** (built, and named tests passed in the latest run), **Claimed, not proven** (act on these) or **Not built yet** (planned by release; nothing to prove yet).',
          ),
          {
            ...bar('Requirements by area and proof state', reqs, ['area', 'proof'], 16, 9),
            settings: { ...stacked(['area', 'proof']), 'graph.x_axis.axis_enabled': 'rotate-45' },
          },
          { ...pie('Proof state', reqs, 'proof'), h: 9 },
          {
            name: 'Tests per snapshot',
            display: 'line',
            query: {
              'source-table': snaps.id,
              aggregation: [
                ['max', snaps.f('tests_total')],
                ['max', snaps.f('tests_failed')],
              ],
              breakout: [snaps.f('taken_at', 'day')],
            },
            w: 12,
            h: 6,
          },
          {
            name: 'SonarQube open issues per snapshot',
            display: 'line',
            query: {
              'source-table': snaps.id,
              aggregation: [['max', snaps.f('sonar_issues')]],
              breakout: [snaps.f('taken_at', 'day')],
            },
            w: 12,
            h: 6,
          },
          grid('Requirements (SRS) with their proof', reqs, [
            'id',
            'proof',
            'tests',
            'statement',
            'area',
            'status',
          ]),
        ],
      },
      {
        name: 'Governance',
        cards: [
          header(
            '## Which standards does the rule engine enforce, and how?\nRules cite their sources; a standard is enforced when at least one rule is checked automatically. KPIs are the catalogue Keystone measures for clients.',
          ),
          bar('Standards by group and status', stds, ['standard_group', 'status']),
          bar('Rules by pack and how they are checked', rules, ['pack', 'checked_by']),
          { ...bar('Rules citing each standard', ruleStd, ['standard']), w: 16 },
          { ...pie('Rules by level', rules, 'level'), w: 8 },
          {
            ...grid('Standards', stds, [
              'name',
              'standard_group',
              'status',
              'rules',
              'automated',
              'card',
              'release',
            ]),
            filters: rel(stds),
          },
          grid('Rules', rules, ['id', 'level', 'title', 'checked_by', 'enforcement', 'sources']),
          { ...bar('KPIs by family and status', kpis, ['family', 'status']), w: 16 },
          pie('KPIs by status', kpis, 'status'),
          grid('KPI catalogue', kpis, [
            'name',
            'family',
            'question',
            'formula',
            'better',
            'target',
            'status',
          ]),
        ],
      },
      {
        name: 'Capabilities',
        cards: [
          header(
            '## How is Keystone doing on every capability?\nPer QA/QE capability: how many of its tools Keystone has adapted (built or partly reached, every tool a peer — ADR 0019) and what comes next; the rule engine by the sources its rules originate from; the QA metrics and KPIs Keystone offers. Filter by capability group.',
          ),
          {
            name: 'Capability scorecard: tools in the engine (built), reached (built or results imported), and what is next',
            display: 'table',
            query: {
              'source-table': capScore.id,
              fields: [
                'branch_group',
                'capability',
                'status',
                'built_percent',
                'reached_percent',
                'built',
                'partly_reached',
                'tools',
                'open_source_options',
                'commercial_options',
                'next_release',
                'adapted_tools',
              ].map((c) => capScore.f(c)),
              'order-by': [
                ['asc', capScore.f('branch_group')],
                ['desc', capScore.f('built_percent')],
              ],
            },
            settings: {
              'table.column_formatting': [
                {
                  columns: ['built_percent'],
                  type: 'range',
                  colors: ['#ED6E6E', '#F9CF48', '#84BB4C'],
                  min_type: 'custom',
                  min_value: 0,
                  max_type: 'custom',
                  max_value: 60,
                },
              ],
            },
            filters: [['group', capScore.f('branch_group')]],
            w: 24,
            h: 10,
          },
          {
            name: 'Rule engine: sources cited, by origin → rule pack',
            display: 'sankey',
            query: count(ruleSources, [ruleSources.f('origin'), ruleSources.f('pack')]),
            settings: { 'sankey.source': 'origin', 'sankey.target': 'pack', 'sankey.value': 'count' },
            w: 14,
            h: 9,
          },
          {
            ...bar(
              'QA metrics and KPIs Keystone offers, by family and status',
              kpis,
              ['family', 'status'],
              10,
              9,
            ),
          },
          {
            ...bar('Capability branches by group and status', branches, ['branch_group', 'status']),
            filters: [['group', branches.f('branch_group')]],
          },
          {
            name: 'Tools: capability group → licence',
            display: 'sankey',
            query: count(tools, [tools.f('branch_group'), tools.f('licence_kind')]),
            settings: {
              'sankey.source': 'branch_group',
              'sankey.target': 'licence_kind',
              'sankey.value': 'count',
            },
            w: 12,
            h: 7,
            filters: [['group', tools.f('branch_group')]],
          },
          {
            ...bar('Tools by group and how far Keystone reaches them', tools, ['branch_group', 'status']),
            filters: [['group', tools.f('branch_group')]],
          },
          { ...bar('SDLC stack options per category and licence', stacks, ['category', 'licence']) },
          {
            ...grid('Capability branches', branches, [
              'name',
              'branch_group',
              'status',
              'next_release',
              'tools',
              'tools_built',
              'free_or_open_source',
            ]),
            filters: [['group', branches.f('branch_group')]],
          },
          {
            ...grid('Tools', tools, [
              'tool',
              'branch',
              'branch_group',
              'licence_kind',
              'parity_level',
              'status',
              'next_release',
            ]),
            filters: [['group', tools.f('branch_group')]],
          },
          {
            ...grid('Adopter stacks', stacks, ['category', 'tool', 'licence', 'status', 'card', 'release']),
            filters: rel(stacks),
          },
          grid(
            'Core capabilities (generator)',
            caps,
            ['name', 'level', 'default_tool', 'module', 'status', 'card', 'release'],
            {},
            12,
          ),
          grid('Modules and adapters', comps, ['name', 'kind', 'version', 'status', 'description'], {}, 12),
        ],
      },
      {
        name: 'Clients',
        cards: [
          header(
            `## How are the client portfolios doing?\nOne row per client product with its verdict; open the client dashboard for runs, defects and cases: ${clientLinks}.`,
          ),
          tile('Client open defects', 'client_open_defects', 'scalar'),
          {
            name: 'Client products by verdict',
            display: 'bar',
            query: count(health, [health.f('client'), health.f('verdict')]),
            settings: stacked(['client', 'verdict']),
            w: 20,
            h: 4,
          },
          {
            name: 'Health per client product (latest run)',
            display: 'table',
            query: {
              'source-table': health.id,
              fields: [
                'client',
                'product',
                'verdict',
                'pass_percent',
                'cases',
                'known_defects',
                'unexpected_failures',
                'open_defects',
                'budget_breaches',
              ].map((c) => health.f(c)),
            },
            w: 24,
            h: 7,
          },
        ],
      },
      {
        name: 'Market and knowledge',
        cards: [
          header(
            '## What does the market offer, and what has Keystone learned?\nTools by licence across the landscape, and what the knowledge intake (web pages, files, videos, chats) mentions most.',
          ),
          pie('Tools in the market by licence', tools, 'licence_kind'),
          {
            name: 'Most mentioned in the knowledge intake',
            display: 'row',
            query: {
              ...count(mentions, [mentions.f('name')]),
              'order-by': [['desc', ['aggregation', 0]]],
              limit: 20,
            },
            w: 16,
            h: 8,
          },
          grid(
            'Knowledge sources',
            know,
            ['title', 'kind', 'captured_at', 'words', 'tools', 'kpis', 'terms'],
            {},
            24,
            6,
          ),
          grid('Mentions', mentions, ['title', 'mention', 'name'], {}, 24, 6),
        ],
      },
      {
        name: 'Library',
        cards: [
          header(
            '## The documents, with every version\nProduct book, sales brochure and matrices: each version with what changed; the book chapters by size.',
          ),
          bar('Versions per document', docs, ['document']),
          bar('Product book chapters (words)', chapters, ['title']),
          grid(
            'Document versions (book, brochure, matrices)',
            docs,
            ['document', 'version', 'released_on', 'change'],
            { 'order-by': [['desc', docs.f('released_on')]] },
          ),
          grid('Product book chapters', chapters, ['file', 'title', 'words', 'sections'], {}, 24, 6),
        ],
      },
    ],
  };

  // Acme in tabs: health at a glance, defects, then cases and budgets; positions flow per tab.
  const trend = q('quality', 'run_trend');
  const suite = q('quality', 'suite_health');
  const green = q('quality', 'time_to_green');
  const speed = q('quality', 'case_speed');
  const clientDecisions = q('quality', 'client_decisions');
  const clientKpi = q('quality', 'client_kpis');
  const evid = q('quality', 'client_evidence');
  const fore = q('quality', 'client_forecasts');
  const chain = q('quality', 'client_trace');
  const manualPlan = q('quality', 'client_manual');
  const automation = q('quality', 'client_automation');
  const sessions = q('quality', 'client_sessions');
  const colour = (column, pairs) =>
    pairs.map(([value, color]) => ({
      columns: [column],
      type: 'single',
      operator: '=',
      value,
      color,
      highlight_row: false,
    }));
  const dims = q('quality', 'client_dimensions');
  const STATUS = {
    evidenced: '#84BB4C',
    'available, not used yet': '#F9CF48',
    planned: '#98D9D9',
    'outside what Keystone sees': '#DCDFE0',
  };
  const beyond = q('quality', 'beyond_testing');
  const clientMods = q('quality', 'client_modules');
  const age = q('quality', 'defect_age');
  const SEVERITY = { critical: '#A50000', high: '#ED6E6E', medium: '#F2A86F', low: '#F9D45C' };
  const severitySeries = Object.fromEntries(Object.entries(SEVERITY).map(([k, color]) => [k, { color }]));
  const unplace = (card) => ({ ...card, row: undefined, col: undefined });
  const byName = (name) => {
    const card = acme.cards.find((c) => c.name === name);
    if (!card) throw new Error(`no Acme card named "${name}"`);
    return unplace(card);
  };
  const productHealthColours = [
    ['Healthy', '#84BB4C'],
    ['Known defects open', '#F9CF48'],
    ['Attention: new failures', '#ED6E6E'],
  ].map(([value, color]) => ({
    columns: ['verdict'],
    type: 'single',
    operator: '=',
    value,
    color,
    highlight_row: false,
  }));
  acme.tabs = [
    {
      name: 'Health',
      cards: [
        header(
          '# Acme · forge portfolio\n**How to read:** one row per product with its verdict — green healthy, amber known defects open (failures that reproduce a filed defect), red new failures to triage. Below: the latest run by product and domain, and the pass rate of every run since the first, with its trend. Filter by product or domain; click any bar for the cases behind it.',
          4,
        ),
        {
          name: 'Decisions for Acme',
          display: 'table',
          query: {
            'source-table': clientDecisions.id,
            fields: ['priority', 'decision', 'evidence', 'owner'].map((c) => clientDecisions.f(c)),
            'order-by': [['asc', clientDecisions.f('priority')]],
          },
          settings: { 'table.column_formatting': priorityColours },
          w: 24,
          h: 5,
        },
        ...[
          'Cases in the latest run',
          'Failing unexpectedly',
          'Known defects reproduced',
          'Open defects',
        ].map((n) => ({ ...byName(n), w: 6 })),
        ...[
          ['Pass rate, all runs, %', 'pass_percent'],
          ['Flaky executions, %', 'flaky_percent'],
          ['Run time p95, minutes', 'p95_run_minutes'],
          ['Mean time to green, hours', 'mean_hours_to_green'],
        ].map(([name, column]) => ({
          name,
          display: 'scalar',
          query: { 'source-table': suite.id, aggregation: [['max', suite.f(column)]] },
          w: 6,
          h: 3,
        })),
        {
          name: 'Health per product (latest run)',
          display: 'table',
          query: {
            'source-table': health.id,
            fields: [
              'product',
              'verdict',
              'pass_percent',
              'cases',
              'passed',
              'known_defects',
              'unexpected_failures',
              'flaky',
              'open_defects',
              'budget_breaches',
            ].map((c) => health.f(c)),
          },
          settings: { 'table.column_formatting': productHealthColours },
          w: 24,
          h: 7,
          filters: [['product', health.f('product')]],
        },
        { ...byName('Results by product'), w: 12, h: 7 },
        { ...byName('Results by domain'), w: 12, h: 7 },
        {
          name: 'Pass rate per run, % (with trend)',
          display: 'line',
          query: {
            'source-table': trend.id,
            aggregation: [['avg', trend.f('pass_percent')]],
            breakout: [trend.f('started_at', 'hour')],
          },
          settings: { 'graph.show_trendline': true, 'graph.y_axis.min': 0, 'graph.y_axis.max': 100 },
          w: 16,
          h: 7,
        },
        {
          ...byName('Run outcomes'),
          name: 'Run status as recorded (a run counts as failed if any case failed, known defects included)',
          w: 8,
          h: 7,
        },
        {
          name: 'Run duration, minutes',
          display: 'bar',
          query: {
            'source-table': trend.id,
            aggregation: [['avg', trend.f('duration_minutes')]],
            breakout: [trend.f('started_at', 'day')],
          },
          w: 24,
          h: 6,
        },
      ],
    },
    {
      name: 'Automation',
      cards: [
        header(
          '## Is the automation healthy?\nRuns by result per day, the pass percentage per run, how long runs take (p95) and how long a red run stays red, flaky executions, pass rate by layer, the slowest and flaky cases, escaped defects by the phase they were found in, and coverage of requirements, risks and platforms.',
        ),
        {
          ...bar('Runs by result per day', trend, ['started_at', 'status'], 12, 6),
          query: count(trend, [trend.f('started_at', 'day'), trend.f('status')]),
        },
        {
          name: 'Automated test pass percentage per day (with trend)',
          display: 'line',
          query: {
            'source-table': trend.id,
            aggregation: [['avg', trend.f('pass_percent')]],
            breakout: [trend.f('started_at', 'day')],
          },
          settings: { 'graph.show_trendline': true, 'graph.y_axis.min': 0, 'graph.y_axis.max': 100 },
          w: 12,
          h: 6,
        },
        {
          name: 'Run time p95 per day, minutes',
          display: 'line',
          sql: 'SELECT started_at::date AS day, round((percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_minutes))::numeric, 2) AS p95_minutes FROM quality.runs WHERE client = {{client}} GROUP BY 1 ORDER BY 1',
          settings: { 'graph.dimensions': ['day'], 'graph.metrics': ['p95_minutes'] },
          w: 12,
          h: 6,
        },
        {
          name: 'Time to green after a red run, hours',
          display: 'bar',
          query: {
            'source-table': green.id,
            aggregation: [['avg', green.f('hours_to_green')]],
            breakout: [green.f('red_at', 'day')],
          },
          w: 12,
          h: 6,
        },
        {
          name: 'Flaky executions per day',
          display: 'line',
          query: {
            'source-table': trend.id,
            aggregation: [['sum', trend.f('flaky')]],
            breakout: [trend.f('started_at', 'day')],
          },
          w: 12,
          h: 6,
        },
        { ...bar('Results by test type (latest run)', cases, ['test_type', 'outcome'], 12, 6) },
        {
          ...bar('Defects by phase found (escaped = production)', defects, ['found_in', 'severity'], 12, 6),
          settings: { ...stacked(['found_in', 'severity']), series_settings: severitySeries },
        },
        {
          name: 'Coverage: requirements, risks, platforms, execution',
          display: 'row',
          query: {
            'source-table': clientKpi.id,
            aggregation: [['max', clientKpi.f('value')]],
            breakout: [clientKpi.f('name')],
            filter: ['and', ['=', clientKpi.f('family'), 'coverage'], ['not-null', clientKpi.f('value')]],
          },
          w: 12,
          h: 6,
        },
        grid(
          'Top flaky offenders (passed only on retry)',
          speed,
          ['title', 'product', 'project', 'duration_seconds'],
          { filter: ['=', speed.f('stability'), 'flaky (passed on retry)'] },
          12,
          6,
        ),
        grid(
          'Slowest cases (latest run)',
          speed,
          ['title', 'product', 'test_type', 'duration_seconds', 'outcome'],
          { 'order-by': [['desc', speed.f('duration_seconds')]], limit: 15 },
          12,
          6,
        ),
      ],
    },
    {
      name: 'Evidence center',
      cards: [
        header(
          "## Before and after, and where it is heading\nBaseline (the first runs) against now, each KPI judged against its target, and least-squares forecasts with 95% prediction intervals — computed in the client's own repository by `npx keystone evidence`; nothing leaves it.",
        ),
        {
          name: 'KPIs: baseline, now, verdict and forecast',
          display: 'table',
          query: {
            'source-table': evid.id,
            fields: [
              'name',
              'baseline',
              'now',
              'change',
              'target',
              'verdict',
              'next_value',
              'next_low',
              'next_high',
              'confidence',
              'to_target',
            ].map((c) => evid.f(c)),
          },
          settings: {
            'table.column_formatting': [
              ['on target', '#84BB4C'],
              ['off target', '#F9CF48'],
            ].map(([value, color]) => ({
              columns: ['verdict'],
              type: 'single',
              operator: '=',
              value,
              color,
              highlight_row: false,
            })),
          },
          w: 24,
          h: 6,
        },
        {
          name: 'Pass rate forecast with its 95% interval (next runs)',
          display: 'line',
          query: {
            'source-table': fore.id,
            aggregation: [
              ['max', fore.f('value')],
              ['max', fore.f('low')],
              ['max', fore.f('high')],
            ],
            breakout: [fore.f('step')],
            filter: ['=', fore.f('kpi'), 'pass_percent'],
          },
          w: 12,
          h: 7,
        },
        {
          name: 'Run duration forecast with its 95% interval (next runs)',
          display: 'line',
          query: {
            'source-table': fore.id,
            aggregation: [
              ['max', fore.f('value')],
              ['max', fore.f('low')],
              ['max', fore.f('high')],
            ],
            breakout: [fore.f('step')],
            filter: ['=', fore.f('kpi'), 'duration_minutes'],
          },
          w: 12,
          h: 7,
        },
      ],
    },
    {
      name: 'Traceability and manual testing',
      cards: [
        header(
          "## From requirement to production\nEach requirement's chain — story, development, testing (automated cases and manual sessions), delivery, production issues — with the links to fix. Computed in the client's repository by `npx keystone requirements`, `manual plan` and `trace`.",
        ),
        {
          ...grid(
            'Requirement chains and the links to fix',
            chain,
            [
              'requirement',
              'title',
              'sprint',
              'commits',
              'verdict',
              'automated',
              'manual',
              'criteria',
              'delivered',
              'production',
              'gaps',
            ],
            { 'order-by': [['desc', chain.f('gap_count')]] },
            24,
            7,
          ),
          settings: {
            'table.column_formatting': colour('verdict', [
              ['Verified', '#84BB4C'],
              ['Partially verified', '#F9CF48'],
              ['Failing', '#ED6E6E'],
              ['Stale', '#F9CF48'],
              ['Unverified', '#DCDFE0'],
              ['Missing', '#DCDFE0'],
            ]),
          },
        },
        header(
          "## What to test by hand, and what to automate\nThe sprint's manual charters (type, level, owner, timebox) and an automation verdict per acceptance criterion with its reason. Sessions recorded with `npx keystone manual session` count as evidence in the requirement ledger.",
        ),
        grid(
          'Manual charters this sprint',
          manualPlan,
          ['story', 'title', 'charter_no', 'type', 'level', 'charter', 'owner', 'timebox_minutes'],
          {},
          24,
          6,
        ),
        {
          ...grid(
            'Automation verdict per acceptance criterion',
            automation,
            ['story', 'criterion', 'verdict', 'reason'],
            {},
            14,
            7,
          ),
          settings: {
            'table.column_formatting': colour('verdict', [
              ['automated', '#84BB4C'],
              ['automate fully', '#98D9D9'],
              ['automate partly', '#F9CF48'],
              ['manual', '#DCDFE0'],
              ['manual for now', '#DCDFE0'],
            ]),
          },
        },
        grid(
          'Manual sessions',
          sessions,
          ['at', 'story', 'criteria', 'type', 'result', 'tester', 'env', 'notes'],
          { 'order-by': [['desc', sessions.f('at')]] },
          10,
          7,
        ),
      ],
    },
    {
      name: 'Defects',
      cards: [
        {
          ...byName('Defects by severity'),
          w: 8,
          settings: { 'pie.dimension': 'severity', 'pie.colors': SEVERITY },
        },
        {
          name: 'Open defects by age',
          display: 'bar',
          query: count(age, [age.f('age_band'), age.f('severity')]),
          settings: { ...stacked(['age_band', 'severity']), series_settings: severitySeries },
          w: 8,
          h: 7,
          filters: [['product', age.f('product')]],
        },
        { ...byName('Defects by product and verdict'), w: 8 },
        {
          name: 'Defects with age, verdict and ticket',
          display: 'table',
          query: {
            'source-table': age.id,
            fields: [
              'id',
              'severity',
              'age_days',
              'product',
              'state',
              'verdict',
              'ticket',
              'ticket_url',
              'title',
            ].map((c) => age.f(c)),
            'order-by': [['desc', age.f('age_days')]],
          },
          settings: { column_settings: { '["name","ticket_url"]': { view_as: 'link' } } },
          w: 24,
          h: 9,
          filters: [['product', age.f('product')]],
        },
      ],
    },
    {
      name: 'What Keystone gives Acme',
      cards: [
        header(
          '# Rigour inside the box. Reach outside it.\n**Inside the box:** every test level, type and technique is done by the book — each held by the rule engine to the standard it comes from (ISTQB, ISO/IEC/IEEE 29119 and 25010, OWASP, WCAG). **Outside the box:** QA/QE goes beyond running tests — every failure explained, defects in your tracker with proof, requirements and risks traced, KPIs measured, decisions prepared, trends watched.',
          4,
        ),
        {
          name: 'Inside the box: levels, types and techniques evidenced in your latest run',
          display: 'scalar',
          sql: "SELECT count(*) FILTER (WHERE status = 'evidenced') || ' of ' || count(*) FROM quality.client_dimensions WHERE client = {{client}}",
          w: 8,
          h: 3,
        },
        {
          name: 'Outside the box: unexplained failures',
          display: 'scalar',
          query: count(cases, [], ['=', cases.f('outcome'), 'failed']),
          w: 8,
          h: 3,
        },
        {
          name: 'Rules your framework is held to',
          display: 'scalar',
          query: count(rules),
          w: 8,
          h: 3,
        },
        header('## Inside the box — every level, type and technique, by the book', 2),
        {
          name: 'Levels, types and techniques: status for Acme',
          display: 'bar',
          query: count(dims, [dims.f('dimension'), dims.f('status')]),
          settings: {
            ...stacked(['dimension', 'status']),
            series_settings: Object.fromEntries(Object.entries(STATUS).map(([k, color]) => [k, { color }])),
          },
          w: 8,
          h: 9,
        },
        {
          name: 'Level, type and technique matrix: evidence, standard and governing rules',
          display: 'table',
          query: {
            'source-table': dims.id,
            fields: [
              'dimension',
              'name',
              'status',
              'cases',
              'passed',
              'known_defects',
              'note',
              'standard',
              'rules',
            ].map((c) => dims.f(c)),
            'order-by': [
              ['asc', dims.f('dimension')],
              ['desc', dims.f('cases')],
            ],
          },
          settings: {
            'table.column_formatting': Object.entries(STATUS).map(([value, color]) => ({
              columns: ['status'],
              type: 'single',
              operator: '=',
              value,
              color,
              highlight_row: false,
            })),
          },
          w: 16,
          h: 9,
        },
        header('## Outside the box — QA/QE beyond running tests', 2),
        {
          name: 'What Keystone gives beyond testing, with the evidence',
          display: 'table',
          query: {
            'source-table': beyond.id,
            fields: ['practice', 'evidence', 'what_it_gives'].map((c) => beyond.f(c)),
            'order-by': [['asc', beyond.f('position')]],
          },
          w: 24,
          h: 9,
        },
        header('## The detail: KPIs, capabilities and the rule engine', 2),
        {
          name: 'QA metrics and KPIs for Acme, against target',
          display: 'table',
          query: {
            'source-table': clientKpi.id,
            fields: ['measured', 'name', 'family', 'value', 'unit', 'target', 'detail'].map((c) =>
              clientKpi.f(c),
            ),
            'order-by': [
              ['asc', clientKpi.f('measured')],
              ['asc', clientKpi.f('family')],
            ],
          },
          settings: {
            'table.column_formatting': [
              ['measured', '#84BB4C'],
              ['targeted, no data yet', '#F9CF48'],
              ['not measured for this client', '#DCDFE0'],
            ].map(([value, color]) => ({
              columns: ['measured'],
              type: 'single',
              operator: '=',
              value,
              color,
              highlight_row: false,
            })),
          },
          w: 24,
          h: 10,
        },
        {
          name: 'KPIs by family: measured or not yet',
          display: 'bar',
          query: count(clientKpi, [clientKpi.f('family'), clientKpi.f('measured')]),
          settings: stacked(['family', 'measured']),
          w: 12,
          h: 7,
        },
        {
          name: 'Rules Acme is checked against, by origin',
          display: 'bar',
          query: {
            'source-table': ruleSources.id,
            aggregation: [['distinct', ruleSources.f('rule_id')]],
            breakout: [ruleSources.f('origin')],
          },
          w: 12,
          h: 7,
        },
        {
          name: 'Capabilities and adapters selected',
          display: 'table',
          query: {
            'source-table': clientMods.id,
            fields: ['module', 'kind', 'version', 'status', 'description'].map((c) => clientMods.f(c)),
          },
          w: 24,
          h: 7,
        },
      ],
    },
    {
      name: 'Cases and budgets',
      cards: [
        { ...byName('Known defects and new failures, case by case'), w: 24 },
        { ...byName('Measurements against their budgets'), w: 24 },
      ],
    },
  ];
  delete acme.cards;
  /** One dashboard per client from the template: its names, and every client query filtered to it. */
  const forClient = (c) => {
    const copy = JSON.parse(
      JSON.stringify(acme)
        .replaceAll('Acme · forge portfolio', `${c.display} · ${c.short} portfolio`)
        .replaceAll('acme-forge', `${c.client}-${c.short}`)
        .replaceAll('Acme', c.display)
        .replaceAll('{{client}}', `'${c.client.replaceAll("'", "''")}'`),
    );
    copy.name = clientName(c);
    for (const card of copy.tabs.flatMap((t) => t.cards)) {
      const id = card.query?.['source-table'];
      if (!clientField.has(id)) continue;
      const only = ['=', ['field', clientField.get(id), null], c.client];
      card.query.filter = card.query.filter ? ['and', card.query.filter, only] : only;
    }
    return copy;
  };
  return [...clients.map(forClient), keystone];
}
