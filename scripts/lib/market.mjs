/**
 * Market and domain intelligence (#537, EVC-8, EVC-9): tool health from repository facts, cited
 * signals, and gap proposals ranked against the SRS. Pure and deterministic (ADR 0011): the same
 * inputs always give the same ranking; a model only ever reaches this through an opt-in adapter.
 */

const DAY = 86_400_000;

/** Health of a project from its repository: archived, stale (no push for a year), slowing (half a year) or active. */
export function healthOf(repo, now = new Date()) {
  if (repo.archived) return 'archived';
  const idle = (now.getTime() - new Date(repo.pushedAt).getTime()) / DAY;
  if (idle > 365) return 'stale';
  if (idle > 182) return 'slowing';
  return 'active';
}

const letters = (s) => s.toLowerCase().replaceAll(/[^a-z0-9]/g, '');
const WORD = /[A-Za-z][A-Za-z0-9.+#-]*/g;

/** A repository plausibly belongs to its tool when a significant word of the tool's name is in its full name. */
export function mappingOk(tool, fullName) {
  const name = letters(fullName);
  return (tool.match(WORD) ?? [])
    .filter((w) => (w.length >= 3 || /\d/.test(w)) && !/^(and|the|tests?|apis?|cli|helpers?)$/i.test(w))
    .some((w) => name.includes(letters(w)) || letters(w).includes(name.split('/').pop() ?? name));
}

const WEIGHT = { high: 3, medium: 2, low: 1 };

/** Signals from tool health: a retired or stale project Keystone builds on or plans is a risk. */
export function healthSignals(health, landscape) {
  return Object.entries(health)
    .filter(([, h]) => h.health === 'archived' || h.health === 'stale')
    .map(([tool, h]) => {
      const entry = landscape.get(tool);
      const used = entry?.status === 'built' || entry?.status === 'planned';
      return {
        id: `health:${tool}`,
        kind: 'tool-health',
        date: h.checkedAt?.slice(0, 10),
        source: h.url,
        claim: `${tool} is ${h.health} (last push ${h.pushedAt?.slice(0, 10)}${h.archived ? ', archived' : ''})${used ? `; Keystone ${entry.status === 'built' ? 'builds on' : 'plans'} it` : ''}`,
        confidence: 'high',
        tools: [tool],
        srs: [],
        branch: entry?.branch,
        risk: used,
      };
    });
}

/** Signals from captured knowledge (#531): terms the product book does not cover, and tools named, each with its source. */
export function knowledgeSignals(sources) {
  return sources.flatMap((s) => [
    ...s.terms
      .filter((t) => !t.inBook)
      .map((t) => ({
        id: `term:${t.term}:${s.sha256.slice(0, 8)}`,
        kind: 'domain-term',
        date: s.capturedAt.slice(0, 10),
        source: s.source,
        claim: `"${t.term}" (${t.category}) appears ${t.count}× in "${s.title}" and is not in the product book`,
        confidence: t.count >= 3 ? 'medium' : 'low',
        term: t.term,
        tools: [],
        srs: [],
      })),
    ...s.tools.map((t) => ({
      id: `mention:${t.name}:${s.sha256.slice(0, 8)}`,
      kind: 'tool-mention',
      date: s.capturedAt.slice(0, 10),
      source: s.source,
      claim: `${t.name} (${t.branch}) named ${t.count}× in "${s.title}"`,
      confidence: t.count >= 3 ? 'medium' : 'low',
      tools: [t.name],
      branch: t.branch,
      srs: [],
    })),
  ]);
}

/** SRS rows from docs/product/srs.md: id, text, status and cards. */
export function srsRows(markdown) {
  return markdown
    .split('\n')
    .map((l) =>
      /^\|\s*([A-Z]{2,4}-\d+)\s*\|\s*(.+?)\s*\|\s*(Built|Partial|Missing)\s*\|\s*(.*?)\s*\|/.exec(l),
    )
    .filter(Boolean)
    .map((m) => ({ id: m[1], text: m[2], status: m[3], cards: m[4].match(/#\d+/g) ?? [] }));
}

const STOP = new Set([
  'and',
  'the',
  'for',
  'with',
  'from',
  'into',
  'its',
  'their',
  'that',
  'this',
  'are',
  'test',
  'testing',
  'tests',
]);
const words = (s) => (s.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? []).filter((w) => !STOP.has(w));

/**
 * The SRS ids a signal speaks to: named ones, else every requirement whose text holds all the
 * significant words of its term, or names one of its tools or the tools' landscape branch words.
 */
export function srsFor(signal, rows) {
  if (signal.srs?.length) return signal.srs;
  const keys = signal.term ? words(signal.term) : [];
  const byTerm = keys.length ? rows.filter((r) => keys.every((k) => words(r.text).includes(k))) : [];
  const byTool = (signal.tools ?? []).flatMap((t) =>
    rows.filter((r) => r.text.toLowerCase().includes(t.toLowerCase())),
  );
  return [...new Set([...byTerm, ...byTool].map((r) => r.id))];
}

/**
 * Gap proposals: every SRS requirement still Missing or Partial that signals speak to, scored by
 * evidence (confidence of its signals), demand (distinct sources) and whether the plan already
 * schedules it; plus the domain terms no requirement covers, as candidates for new requirements.
 */
export function rankGaps(rows, signals, planned = new Set()) {
  const open = rows.filter((r) => r.status !== 'Built');
  const gaps = open
    .map((r) => {
      const own = signals.filter((s) => srsFor(s, rows).includes(r.id));
      const evidence = own.reduce((n, s) => n + (WEIGHT[s.confidence] ?? 1), 0);
      const demand = new Set(own.map((s) => s.source)).size;
      const score = evidence + 2 * demand + (planned.has(r.id) ? 0 : 1);
      return { ...r, evidence, demand, planned: planned.has(r.id), score, signals: own.map((s) => s.id) };
    })
    .filter((g) => g.signals.length)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const uncovered = new Map();
  for (const s of signals.filter((x) => x.kind === 'domain-term' && !srsFor(x, rows).length)) {
    const u = uncovered.get(s.term) ?? { term: s.term, sources: new Set(), evidence: 0 };
    u.sources.add(s.source);
    u.evidence += WEIGHT[s.confidence] ?? 1;
    uncovered.set(s.term, u);
  }
  const candidates = [...uncovered.values()]
    .map((u) => ({
      term: u.term,
      demand: u.sources.size,
      evidence: u.evidence,
      score: u.evidence + 2 * u.sources.size,
    }))
    .sort((a, b) => b.score - a.score || a.term.localeCompare(b.term));
  return { gaps, candidates };
}

const RANK = { archived: 0, stale: 1, slowing: 2, unknown: 3, active: 4 };

/** Health of a client's tools in place (EVC-9): the followed ones, most at risk first. */
export function domainHealth(placed, tools) {
  return placed
    .map((t) => ({ tool: t.tool, ...tools[t.tool] }))
    .filter((t) => t.health)
    .sort((a, b) => RANK[a.health] - RANK[b.health] || a.tool.localeCompare(b.tool));
}
