/**
 * Market and domain intelligence (#537, EVC-8): tool health for every open-source tool in the
 * landscape, cited signals, and gap proposals ranked against the SRS. Rules: scripts/lib/market.mjs.
 *
 *   npm run market                    rank from the recorded health, signals and knowledge
 *   npm run market -- --refresh       first re-read tool health from GitHub (REST, ~2 calls a tool)
 *   npm run market -- signal --source <url> --claim "<text>" [--srs EVC-8,ADP-1] [--tools A,B]
 *                         [--kind competitor|review|radar|tool|other] [--confidence high|medium|low]
 *
 * Health: catalogue/market/tool-health.json. Cited signals: catalogue/market/signals.json (a
 * research provider's export enters the same way, on the user's own licence). Writes
 * reports/market.{md,json} and the ranked proposal knowledge/proposals/<date>-market-gaps.md.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tool } from './lib/bin.mjs';
import {
  healthOf,
  healthSignals,
  knowledgeSignals,
  mappingOk,
  rankGaps,
  srsFor,
  srsRows,
} from './lib/market.mjs';

const root = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const json = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);
const write = (f, v) => writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`);
const list = (v) =>
  v
    ? v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
const files = {
  repos: path.join(root, 'catalogue/market/tool-repos.json'),
  health: path.join(root, 'catalogue/market/tool-health.json'),
  signals: path.join(root, 'catalogue/market/signals.json'),
};
const today = new Date().toISOString().slice(0, 10);

const signalFile = json(files.signals, {
  $comment:
    'Cited market and domain signals (#537): each names its source, date, confidence and, where known, the SRS ids it speaks to. Add with npm run market -- signal.',
  signals: [],
});
if (argv[0] === 'signal') {
  const source = opt('source');
  const claim = opt('claim');
  if (!source || !claim) {
    console.error('market signal: --source <url> and --claim "<text>" are required');
    process.exit(2);
  }
  const confidence = opt('confidence') ?? 'medium';
  if (!['high', 'medium', 'low'].includes(confidence)) {
    console.error('market signal: --confidence is high, medium or low');
    process.exit(2);
  }
  const signal = {
    id: `signal:${today}:${signalFile.signals.length + 1}`,
    kind: opt('kind') ?? 'other',
    date: today,
    source,
    claim,
    confidence,
    tools: list(opt('tools')),
    srs: list(opt('srs')),
  };
  signalFile.signals.push(signal);
  write(files.signals, signalFile);
  console.log(`market: recorded ${signal.id}`);
  process.exit(0);
}

// The landscape's tools, by name.
const landscape = new Map();
const walk = (o, branch) => {
  if (Array.isArray(o)) o.forEach((x) => walk(x, branch));
  else if (o && typeof o === 'object') {
    if (o.name && o.licence) landscape.set(o.name, { ...o, branch });
    for (const [k, v] of Object.entries(o)) walk(v, k === 'tools' ? (o.name ?? o.title ?? branch) : branch);
  }
};
walk(json(path.join(root, 'catalogue/landscape.json'), {}));

// Refresh: repository facts over GitHub REST (never GraphQL: its quota is shared with the board).
let health = json(files.health, { checkedAt: null, tools: {} });
if (argv.includes('--refresh')) {
  const token =
    process.env.GITHUB_TOKEN ??
    execFileSync(tool('gh'), ['auth', 'token'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  const get = async (route) => {
    const res = await fetch(`https://api.github.com/${route}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });
    return res.ok ? res.json() : { status: res.status };
  };
  const now = new Date();
  const tools = {};
  const entries = Object.entries(json(files.repos, { repos: {} }).repos);
  for (let i = 0; i < entries.length; i += 6)
    await Promise.all(
      entries.slice(i, i + 6).map(async ([name, entry]) => {
        const repo = typeof entry === 'string' ? entry : entry.repo;
        const r = await get(`repos/${repo}`);
        if (!r.full_name) {
          tools[name] = {
            repo,
            health: 'unknown',
            error: `GitHub answered ${r.status}`,
            checkedAt: now.toISOString(),
          };
          return;
        }
        const rel = await get(`repos/${r.full_name}/releases/latest`);
        const facts = { archived: r.archived, pushedAt: r.pushed_at };
        tools[name] = {
          repo: r.full_name,
          url: r.html_url,
          stars: r.stargazers_count,
          pushedAt: r.pushed_at,
          archived: r.archived,
          release: rel.tag_name ?? null,
          releasedAt: rel.published_at ?? null,
          health: healthOf(facts, now),
          mapping:
            typeof entry === 'string' ? (mappingOk(name, r.full_name) ? 'verified' : 'check') : 'declared',
          checkedAt: now.toISOString(),
        };
      }),
    );
  health = {
    checkedAt: now.toISOString(),
    tools: Object.fromEntries(Object.entries(tools).sort(([a], [b]) => a.localeCompare(b))),
  };
  write(files.health, health);
}

// Signals: recorded, from tool health, and from captured knowledge.
const knowledgeDir = path.join(root, 'knowledge/sources');
const sources = existsSync(knowledgeDir)
  ? readdirSync(knowledgeDir)
      .filter((f) => f.endsWith('.json'))
      .sort((a, b) => a.localeCompare(b))
      .map((f) => json(path.join(knowledgeDir, f), null))
      .filter(Boolean)
  : [];
const signals = [
  ...signalFile.signals,
  ...healthSignals(health.tools, landscape),
  ...knowledgeSignals(sources),
];
const rows = srsRows(readFileSync(path.join(root, 'docs/product/srs.md'), 'utf8'));
const planned = new Set(
  readFileSync(path.join(root, 'docs/product/plan.md'), 'utf8').match(/\b[A-Z]{2,4}-\d+\b/g) ?? [],
);
const { gaps, candidates } = rankGaps(rows, signals, planned);

const byHealth = Object.values(health.tools).reduce(
  (m, h) => ({ ...m, [h.health]: (m[h.health] ?? 0) + 1 }),
  {},
);
const flagged = Object.entries(health.tools).filter(([, h]) => h.health !== 'active');
const unmapped = Object.entries(health.tools).filter(([, h]) => h.mapping === 'check' || h.error);
const md = [
  '# Market and domain intelligence',
  '',
  `${today} · tool health checked ${health.checkedAt?.slice(0, 10) ?? 'never'} for ${Object.keys(health.tools).length} open-source tools (${Object.entries(
    byHealth,
  )
    .map(([k, v]) => `${k} ${v}`)
    .join(
      ', ',
    )}) · ${signals.length} signals (${signalFile.signals.length} recorded, ${sources.length} knowledge sources)`,
  '',
  '## Ranked gap proposals against the SRS',
  '',
  'Score = evidence (confidence of the signals: high 3, medium 2, low 1) + 2 × distinct sources + 1 when the plan does not yet schedule it. A proposal, not a decision: the owner accepts it into the plan.',
  '',
  '| Rank | SRS | Requirement | Status | In plan | Signals | Sources | Score |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...gaps.map(
    (g, i) =>
      `| ${i + 1} | ${g.id} | ${g.text.slice(0, 90)} | ${g.status} | ${g.planned ? 'yes' : 'no'} | ${g.signals.length} | ${g.demand} | ${g.score} |`,
  ),
  '',
  '## Domain terms no requirement covers',
  '',
  candidates.length
    ? candidates
        .slice(0, 15)
        .map((c) => `- ${c.term} — ${c.demand} source(s), score ${c.score}`)
        .join('\n')
    : 'None.',
  '',
  '## Tool health flags',
  '',
  flagged.length
    ? flagged
        .map(([name, h]) =>
          `- ${name}: ${h.health}${h.pushedAt ? `, last push ${h.pushedAt.slice(0, 10)}` : ''}${h.error ? ` (${h.error})` : ''}${landscape.get(name)?.status ? ` · Keystone: ${landscape.get(name).status}` : ''} ${h.url ?? ''}`.trimEnd(),
        )
        .join('\n')
    : 'None.',
  '',
  unmapped.length
    ? `Mappings to check (repository name does not match the tool, or not found): ${unmapped.map(([n, h]) => `${n} → ${h.repo}`).join('; ')}`
    : 'Every repository mapping matches its tool.',
  '',
  '## Signals',
  '',
  ...signals
    .filter((s) => s.kind !== 'domain-term')
    .map(
      (s) =>
        `- [${s.confidence}] ${s.claim} — ${s.source}${srsFor(s, rows).length ? ` (${srsFor(s, rows).join(', ')})` : ''}`,
    ),
  '',
].join('\n');
mkdirSync(path.join(root, 'reports'), { recursive: true });
writeFileSync(path.join(root, 'reports/market.md'), md);
write(path.join(root, 'reports/market.json'), {
  at: new Date().toISOString(),
  byHealth,
  gaps,
  candidates,
  signals,
});
if (!argv.includes('--no-proposal')) {
  mkdirSync(path.join(root, 'knowledge/proposals'), { recursive: true });
  writeFileSync(path.join(root, `knowledge/proposals/${today}-market-gaps.md`), md);
}
console.log(
  `market: ${gaps.length} SRS gaps ranked, ${candidates.length} uncovered terms, ${flagged.length} tool health flags → reports/market.md`,
);
