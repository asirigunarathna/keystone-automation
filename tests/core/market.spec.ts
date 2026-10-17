import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Market and domain intelligence (#537, EVC-8): tool health from repository facts, cited signals and
// gap proposals ranked against the SRS, all deterministic.
type Signal = {
  id: string;
  kind: string;
  source: string;
  confidence: string;
  srs: string[];
  tools: string[];
  term?: string;
};
type Row = { id: string; text: string; status: string; cards: string[] };
type Lib = {
  domainHealth: (placed: { tool: string }[], tools: object) => { tool: string; health: string }[];
  healthOf: (r: { archived: boolean; pushedAt: string }, now: Date) => string;
  mappingOk: (tool: string, fullName: string) => boolean;
  healthSignals: (h: object, landscape: Map<string, object>) => (Signal & { risk: boolean; claim: string })[];
  knowledgeSignals: (sources: object[]) => Signal[];
  srsRows: (md: string) => Row[];
  srsFor: (s: Partial<Signal>, rows: Row[]) => string[];
  rankGaps: (
    rows: Row[],
    signals: Partial<Signal>[],
    planned: Set<string>,
  ) => {
    gaps: (Row & { score: number; demand: number; planned: boolean })[];
    candidates: { term: string; demand: number }[];
  };
};
const lib = (): Promise<Lib> =>
  import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/market.mjs')).href) as Promise<Lib>;
const now = new Date('2026-10-12T00:00:00Z');

test('health comes from repository facts', async () => {
  const { healthOf } = await lib();
  expect(healthOf({ archived: true, pushedAt: '2026-10-01' }, now)).toBe('archived');
  expect(healthOf({ archived: false, pushedAt: '2025-09-01' }, now)).toBe('stale');
  expect(healthOf({ archived: false, pushedAt: '2026-03-01' }, now)).toBe('slowing');
  expect(healthOf({ archived: false, pushedAt: '2026-10-01' }, now)).toBe('active');
});

test('a repository mapping must match its tool', async () => {
  const { mappingOk } = await lib();
  expect(mappingOk('Playwright MCP', 'microsoft/playwright-mcp')).toBe(true);
  expect(mappingOk('k6', 'grafana/k6')).toBe(true);
  expect(mappingOk('Deequ (Spark)', 'awslabs/deequ')).toBe(true);
  expect(mappingOk('Espresso', 'android/android-test')).toBe(false);
});

test('signals carry their source; a retired tool Keystone builds on is a risk', async () => {
  const { healthSignals, knowledgeSignals } = await lib();
  const health = {
    Old: {
      health: 'archived',
      archived: true,
      pushedAt: '2025-01-01',
      url: 'https://github.com/o/old',
      checkedAt: '2026-10-12',
    },
    Fine: { health: 'active', pushedAt: '2026-10-01', url: 'https://github.com/o/fine' },
  };
  const [s] = healthSignals(health, new Map([['Old', { status: 'built', branch: 'Web' }]]));
  expect(s).toMatchObject({
    kind: 'tool-health',
    source: 'https://github.com/o/old',
    confidence: 'high',
    risk: true,
  });
  expect(s!.claim).toContain('Keystone builds on it');
  const k = knowledgeSignals([
    {
      source: 'https://example.test/review',
      title: 'Review',
      capturedAt: '2026-10-11T00:00:00Z',
      sha256: 'abcdef0123',
      terms: [
        { term: 'executable verification', category: 'practices', count: 3, inBook: false },
        { term: 'acceptance criteria', category: 'practices', count: 1, inBook: true },
      ],
      tools: [{ name: 'Trace.Space', branch: 'Traceability', count: 2 }],
    },
  ]);
  expect(k.map((x) => [x.kind, x.confidence, x.source])).toEqual([
    ['domain-term', 'medium', 'https://example.test/review'],
    ['tool-mention', 'low', 'https://example.test/review'],
  ]);
});

test('gaps rank open SRS requirements by evidence and demand; uncovered terms become candidates', async () => {
  const { srsRows, srsFor, rankGaps } = await lib();
  const rows = srsRows(
    [
      '| TRC-7 | Every acceptance criterion has an evidence-backed verdict | Missing | #535 |',
      '| TRC-1 | Requirement traceability to cases | Built | #104 |',
      '| ADP-9 | Adapters for Trace.Space and Jama | Partial | #9 |',
    ].join('\n'),
  );
  expect(rows.map((r) => [r.id, r.status, r.cards])).toEqual([
    ['TRC-7', 'Missing', ['#535']],
    ['TRC-1', 'Built', ['#104']],
    ['ADP-9', 'Partial', ['#9']],
  ]);
  expect(srsFor({ term: 'acceptance criterion', tools: [] }, rows)).toEqual(['TRC-7']);
  expect(srsFor({ tools: ['Trace.Space'] }, rows)).toEqual(['ADP-9']);
  const signals = [
    {
      id: 'a',
      kind: 'domain-term',
      term: 'acceptance criterion',
      source: 'u1',
      confidence: 'high',
      tools: [],
    },
    {
      id: 'b',
      kind: 'domain-term',
      term: 'acceptance criterion',
      source: 'u2',
      confidence: 'low',
      tools: [],
    },
    { id: 'c', kind: 'tool-mention', source: 'u1', confidence: 'low', tools: ['Trace.Space'] },
    { id: 'd', kind: 'domain-term', term: 'shift-left budget', source: 'u3', confidence: 'low', tools: [] },
    { id: 'e', kind: 'competitor', source: 'u4', confidence: 'medium', srs: ['TRC-1'], tools: [] },
  ];
  const { gaps, candidates } = rankGaps(rows, signals, new Set(['TRC-7']));
  // TRC-7: evidence 3+1, 2 sources, planned → 8; ADP-9: 1 + 2 + 1 (not planned) → 4; Built TRC-1 is no gap.
  expect(gaps.map((g) => [g.id, g.score, g.demand, g.planned])).toEqual([
    ['TRC-7', 8, 2, true],
    ['ADP-9', 4, 1, false],
  ]);
  expect(candidates).toEqual([{ term: 'shift-left budget', demand: 1, evidence: 1, score: 3 }]);
});

test('a client sees the health of its own tools, most at risk first (EVC-9)', async () => {
  const { domainHealth } = await lib();
  const tools = {
    Cypress: { health: 'active', pushedAt: '2026-10-01' },
    WinAppDriver: { health: 'stale', pushedAt: '2025-04-14' },
  };
  expect(
    domainHealth([{ tool: 'Cypress' }, { tool: 'WinAppDriver' }, { tool: 'In-house runner' }], tools),
  ).toEqual([
    { tool: 'WinAppDriver', health: 'stale', pushedAt: '2025-04-14' },
    { tool: 'Cypress', health: 'active', pushedAt: '2026-10-01' },
  ]);
});
