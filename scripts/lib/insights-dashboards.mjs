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
  const forecast = q('keystone', 'release_forecast');
  const gaps = q('keystone', 'plan_gaps');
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
  const scalar = (name, query, w = 4) => ({ name, display: 'scalar', query, w, h: 3 });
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
  const latest = (t, column) => ({
    'source-table': t.id,
    fields: [t.f(column)],
    'order-by': [['desc', t.f('taken_at')]],
    limit: 1,
  });

  const keystone = {
    name: 'Keystone 360',
    description:
      'Everything the product book holds, as live data: plan and release forecast, requirements and proof, rules against standards, capabilities and tools, SDLC stacks, KPIs, market and knowledge, documents, delivery. Every chart drills through to its rows.',
    parameters: [milestone, group],
    tabs: [
      {
        name: 'Overview',
        cards: [
          header(
            '# Keystone 360\n**How to read:** the scorecard answers "are we on target?" — every measure with its target and a verdict (green on target, amber needs attention, blue information, grey owner decision or not measured). Charts below show the trend; every chart drills to its rows; each tab follows a chapter of the product book. Client view: [Acme · forge portfolio]({{dashboard:Acme · forge portfolio QA health}}).',
            4,
          ),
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
          {
            name: 'Release progress (% of cards done)',
            display: 'bar',
            sql: "SELECT release, percent_done FROM keystone.release_forecast ORDER BY string_to_array(release, '.')::int[]",
            settings: { 'graph.dimensions': ['release'], 'graph.metrics': ['percent_done'] },
            w: 12,
            h: 7,
          },
          {
            name: 'Open cards over time (with trend)',
            display: 'line',
            query: {
              'source-table': flowView.id,
              aggregation: [['sum', flowView.f('open_cards')]],
              breakout: [flowView.f('day', 'day')],
            },
            settings: { 'graph.show_trendline': true },
            w: 12,
            h: 7,
          },
          grid('To add to the plan (empty: nothing missing)', gaps, ['gap'], {}, 24, 4),
        ],
      },
      {
        name: 'Plan and forecast',
        cards: [
          grid(
            'Release forecast at the recent closing rate',
            forecast,
            ['release', 'cards', 'done', 'open', 'percent_done', 'cards_per_day', 'forecast_date'],
            {},
            12,
            7,
          ),
          {
            name: 'Cards done and open per release',
            display: 'bar',
            sql: "SELECT release, done, open FROM keystone.release_forecast ORDER BY string_to_array(release, '.')::int[]",
            settings: {
              'stackable.stack_type': 'stacked',
              'graph.dimensions': ['release'],
              'graph.metrics': ['done', 'open'],
            },
            w: 12,
            h: 7,
          },
          {
            name: 'Cards opened and completed per day (with trend)',
            display: 'line',
            query: {
              'source-table': flowView.id,
              aggregation: [
                ['sum', flowView.f('opened')],
                ['sum', flowView.f('completed')],
              ],
              breakout: [flowView.f('day', 'day')],
            },
            settings: { 'graph.show_trendline': true },
            w: 24,
            h: 7,
          },
          { ...bar('Cards by release and status', cards, ['release', 'status']), filters: rel(cards) },
          { ...pie('Cards by type', issues, 'type'), w: 6 },
          { ...pie('Cards by area', issues, 'area'), w: 6 },
          {
            ...grid('Cards', cards, ['number', 'title', 'status', 'release', 'milestone', 'track', 'type']),
            filters: rel(cards),
          },
        ],
      },
      {
        name: 'Requirements and proof',
        cards: [
          header(
            '## Requirements and proof\nEvery SRS requirement is in one of three states: **Proven by tests** (built, and named tests passed in the latest run), **Claimed, not proven** (built or partial, but its tests are missing or failing — act on these) and **Not built yet** (planned by release; nothing to prove yet).',
          ),
          {
            ...bar('Requirements by area and proof state', reqs, ['area', 'proof'], 16, 9),
            settings: { ...stacked(['area', 'proof']), 'graph.x_axis.axis_enabled': 'rotate-45' },
          },
          pie('Proof state', reqs, 'proof'),
          grid('Requirements (SRS) with their proof', reqs, [
            'id',
            'area',
            'statement',
            'status',
            'proof',
            'tests',
          ]),
        ],
      },
      {
        name: 'Rules and standards',
        cards: [
          bar('Rules by pack and how they are checked', rules, ['pack', 'checked_by']),
          bar('Standards by group and status', stds, ['standard_group', 'status']),
          { ...pie('Rules by level', rules, 'level'), w: 8 },
          { ...bar('Rules citing each standard', ruleStd, ['standard']), w: 16 },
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
          grid('Rule ↔ standard', ruleStd, ['rule_id', 'standard', 'standard_group'], {}, 24, 6),
        ],
      },
      {
        name: 'Capabilities and tools',
        cards: [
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
          { ...bar('Modules and adapters by kind and status', comps, ['kind', 'status']) },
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
        name: 'SDLC stacks',
        cards: [
          { ...bar('Options per SDLC category and licence', stacks, ['category', 'licence']), w: 16 },
          pie('Options built and planned', stacks, 'status'),
          {
            ...grid('Adopter stacks', stacks, ['category', 'tool', 'licence', 'status', 'card', 'release']),
            filters: rel(stacks),
          },
        ],
      },
      {
        name: 'KPIs',
        cards: [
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
        name: 'Market and knowledge',
        cards: [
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
        name: 'Documents',
        cards: [
          bar('Versions per document', docs, ['document']),
          bar('Product book chapters (words)', chapters, ['title']),
          grid(
            'Document versions (book, brochure, matrices)',
            docs,
            ['document', 'version', 'released_on', 'change'],
            {
              'order-by': [['desc', docs.f('released_on')]],
            },
          ),
          grid('Product book chapters', chapters, ['file', 'title', 'words', 'sections'], {}, 24, 6),
        ],
      },
      {
        name: 'Delivery',
        cards: [
          scalar('Pull requests merged', count(prs), 6),
          scalar('Releases', count(releases), 6),
          scalar('Tests in the latest snapshot', latest(snaps, 'tests_total'), 6),
          scalar('Claims proven (latest)', latest(snaps, 'claims_proven'), 6),
          {
            name: 'Merged pull requests per day (with trend)',
            display: 'line',
            query: count(prs, [prs.f('merged_at', 'day')]),
            settings: { 'graph.show_trendline': true },
            w: 12,
            h: 7,
          },
          pie('Pull requests by kind', prs, 'kind', 6),
          {
            name: 'Lead time per pull request (hours, by day)',
            display: 'line',
            query: {
              'source-table': prs.id,
              aggregation: [['avg', prs.f('lead_hours')]],
              breakout: [prs.f('merged_at', 'day')],
            },
            w: 6,
            h: 7,
          },
          {
            name: 'CI runs by day and outcome',
            display: 'bar',
            query: count(ci, [ci.f('created_at', 'day'), ci.f('conclusion')]),
            settings: stacked(['created_at', 'conclusion']),
            w: 12,
            h: 7,
          },
          {
            name: 'Tests over time',
            display: 'line',
            query: {
              'source-table': snaps.id,
              aggregation: [['max', snaps.f('tests_total')]],
              breakout: [snaps.f('taken_at', 'day')],
            },
            w: 12,
            h: 7,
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
            ['number', 'title', 'kind', 'merged_at', 'lead_hours'],
            { 'order-by': [['desc', prs.f('merged_at')]] },
            16,
          ),
        ],
      },
    ],
  };
  // Acme in tabs: health at a glance, defects, then cases and budgets; positions flow per tab.
  const health = q('quality', 'product_health');
  const trend = q('quality', 'run_trend');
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
