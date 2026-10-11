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
        name: 'Cases that reproduce a defect or fail',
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

  const keystone = {
    name: 'Keystone 360',
    description:
      "Keystone's QA/QE health and everything happening in the IP: requirements proven, tests, CI, delivery flow, plan per release, tool landscape, product documents. Click through any chart.",
    parameters: [milestone],
    cards: [
      {
        text: '# Keystone 360\nPresent: requirements proven, tests, plan · Past: pull requests, CI, releases · Future: release progress and the trend of delivery.',
        row: 0,
        col: 0,
        w: 24,
        h: 3,
      },
      {
        name: 'Requirements proven by tests',
        display: 'scalar',
        query: count(reqs, [], ['=', reqs.f('proven'), true]),
        row: 3,
        col: 0,
        w: 6,
        h: 3,
      },
      {
        name: 'Tests in the latest snapshot',
        display: 'scalar',
        query: { 'source-table': snaps.id, aggregation: [['max', snaps.f('tests_total')]] },
        row: 3,
        col: 6,
        w: 6,
        h: 3,
      },
      { name: 'Pull requests merged', display: 'scalar', query: count(prs), row: 3, col: 12, w: 6, h: 3 },
      { name: 'Releases', display: 'scalar', query: count(releases), row: 3, col: 18, w: 6, h: 3 },
      {
        name: 'Merged pull requests per day (with trend)',
        display: 'line',
        query: count(prs, [prs.f('merged_at', 'day')]),
        settings: { 'graph.show_trendline': true },
        row: 6,
        col: 0,
        w: 12,
        h: 7,
      },
      {
        name: 'Pull requests by kind',
        display: 'pie',
        query: count(prs, [prs.f('kind')]),
        settings: { 'pie.dimension': 'kind' },
        row: 6,
        col: 12,
        w: 6,
        h: 7,
      },
      {
        name: 'Lead time per pull request (hours, average by day)',
        display: 'line',
        query: {
          'source-table': prs.id,
          aggregation: [['avg', prs.f('lead_hours')]],
          breakout: [prs.f('merged_at', 'day')],
        },
        row: 6,
        col: 18,
        w: 6,
        h: 7,
      },
      {
        name: 'CI runs by day and outcome',
        display: 'bar',
        query: count(ci, [ci.f('created_at', 'day'), ci.f('conclusion')]),
        settings: stacked(['created_at', 'conclusion']),
        row: 13,
        col: 0,
        w: 12,
        h: 7,
      },
      {
        name: 'Requirements by status',
        display: 'bar',
        query: count(reqs, [reqs.f('area'), reqs.f('status')]),
        settings: stacked(['area', 'status']),
        row: 13,
        col: 12,
        w: 12,
        h: 7,
      },
      {
        name: 'Plan: cards by release and status',
        display: 'bar',
        query: count(cards, [cards.f('milestone'), cards.f('status')]),
        settings: { ...stacked(['milestone', 'status']), 'graph.x_axis.labels_enabled': false },
        row: 20,
        col: 0,
        w: 24,
        h: 8,
        filters: [['milestone', cards.f('milestone')]],
      },
      {
        name: 'Tool landscape by group and parity level',
        display: 'bar',
        query: count(tools, [tools.f('branch_group'), tools.f('parity_level')]),
        settings: stacked(['branch_group', 'parity_level']),
        row: 28,
        col: 0,
        w: 12,
        h: 7,
      },
      {
        name: 'Tools by licence',
        display: 'pie',
        query: count(tools, [tools.f('licence')]),
        settings: { 'pie.dimension': 'licence' },
        row: 28,
        col: 12,
        w: 12,
        h: 7,
      },
      {
        name: 'Cards',
        display: 'table',
        query: {
          'source-table': cards.id,
          fields: ['number', 'title', 'status', 'milestone', 'track'].map((c) => cards.f(c)),
        },
        row: 35,
        col: 0,
        w: 24,
        h: 8,
        filters: [['milestone', cards.f('milestone')]],
      },
      {
        name: 'Releases',
        display: 'table',
        query: {
          'source-table': releases.id,
          fields: [releases.f('tag'), releases.f('released_at')],
          'order-by': [['desc', releases.f('released_at')]],
        },
        row: 43,
        col: 0,
        w: 8,
        h: 8,
      },
      {
        name: 'Product book and brochure versions',
        display: 'table',
        query: {
          'source-table': docs.id,
          fields: ['document', 'version', 'released_on', 'change'].map((c) => docs.f(c)),
          'order-by': [['desc', docs.f('released_on')]],
        },
        row: 43,
        col: 8,
        w: 16,
        h: 8,
      },
    ],
  };
  return [acme, keystone];
}
