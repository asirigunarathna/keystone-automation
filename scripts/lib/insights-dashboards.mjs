/**
 * The insights dashboards as code (#530, #542): Metabase questions on the insights tables, so
 * every chart drills through to the rows behind it. Layout: 24 columns; past (trends), present
 * (latest state) and future (plan, trend lines) on one page each.
 */
export function dashboards({ table, field }) {
  const q = (schema, name) => {
    const t = table(schema, name);
    const f = (column, unit) => [
      'field',
      field(schema, name, column),
      unit ? { 'temporal-unit': unit } : null,
    ];
    return { id: t.id, f };
  };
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
            '# Keystone 360 · decide\n**Decisions now** are ranked P1 (act today) to P3 (plan), each with its evidence and owner. Green bars are gates against their goal; blue bars are growth towards the full scope. The release outlook shows its confidence: a date is only given when there is enough history to trust it. Client view: [Acme · forge portfolio]({{dashboard:Acme · forge portfolio QA health}}).',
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
            '## Are we delivering, and when will each release land?\nScope and completion per day, the plan per release, and how pull requests and CI flow. Filter by release.',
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
            '## How are the client portfolios doing?\nOne row per client product with its verdict; open the client dashboard for runs, defects and cases: [Acme · forge portfolio]({{dashboard:Acme · forge portfolio QA health}}).',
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
  const clientDecisions = q('quality', 'client_decisions');
  const clientKpi = q('quality', 'client_kpis');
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
      name: 'Keystone for Acme',
      cards: [
        header(
          '## What Keystone gives Acme\nThe QA metrics and KPIs measured for the forge portfolio against their targets, the capabilities and adapters Acme selected, and the rule engine its framework is checked against, by where each rule comes from.',
        ),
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
  return [acme, keystone];
}
