/**
 * Keystone's product set as rows for the insights store (#551): what the product book, the
 * matrices and the brochure say, as tables to chart and drill into — rules and the standards they
 * cite, KPIs, capabilities, modules and adapters, tools and SDLC stacks, knowledge intake, book
 * chapters and document versions. Pure reads of the repository; the plan comes from readPlan.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { AUTOMATED, licenceOf, matrices } from './matrices-data.mjs';

/** Where a rule's source comes from, so the rule engine can be read by its origins. */
export function originOf(source) {
  const s = String(source);
  if (/Software Testing Foundations|Advanced Software Testing|ISTQB/.test(s))
    return 'ISTQB body of knowledge';
  if (/GDPR|HIPAA|PCI DSS|FDA|DO-178|DO-330|26262|62304/.test(s)) return 'Regulation and safety standards';
  if (/OWASP|NIST|CERT|MISRA/.test(s)) return 'Security standards';
  if (/ISO|IEC|IEEE|W3C|WCAG/.test(s)) return 'ISO, IEC, IEEE and W3C standards';
  if (/DORA|Continuous Delivery|Scrum|Agile|SAFe|CMMI|TMMi|SRE|ITIL/.test(s))
    return 'Delivery and process practice';
  if (/Keystone|ADR/.test(s)) return 'Keystone decisions (ADRs)';
  return 'Industry practice and literature';
}

const words = (text) => (text.match(/\S+/g) ?? []).length;

export const PRODUCT_SET_SCHEMA = `
CREATE TABLE IF NOT EXISTS keystone.rules (id text PRIMARY KEY, pack text, level text, title text, statement text, automated boolean, enforcement text, sources text);
CREATE TABLE IF NOT EXISTS keystone.rule_standards (rule_id text, standard text, standard_group text);
CREATE TABLE IF NOT EXISTS keystone.standards (id text PRIMARY KEY, name text, standard_group text, status text, rules int, automated int, card text, release text);
CREATE TABLE IF NOT EXISTS keystone.kpis (id text PRIMARY KEY, family text, name text, question text, formula text, better text, target text, status text, ref text);
CREATE TABLE IF NOT EXISTS keystone.capabilities (key text PRIMARY KEY, name text, level text, default_tool text, module text, status text, card text, release text);
CREATE TABLE IF NOT EXISTS keystone.branches (key text PRIMARY KEY, name text, branch_group text, status text, next_release text, tools int, tools_built int, free_option boolean);
CREATE TABLE IF NOT EXISTS keystone.integrations (category text, tool text, licence text, status text, card text, release text);
CREATE TABLE IF NOT EXISTS keystone.components (name text, kind text, version text, status text, description text);
CREATE TABLE IF NOT EXISTS keystone.knowledge (title text, kind text, captured_at timestamptz, words int, tools int, kpis int, terms int);
CREATE TABLE IF NOT EXISTS keystone.knowledge_mentions (title text, mention text, name text);
CREATE TABLE IF NOT EXISTS keystone.book_chapters (file text PRIMARY KEY, title text, words int, sections int);
CREATE TABLE IF NOT EXISTS keystone.plan_gaps (gap text);
CREATE TABLE IF NOT EXISTS keystone.rule_sources (rule_id text, pack text, source text, origin text);
ALTER TABLE keystone.tools ADD COLUMN IF NOT EXISTS licence_kind text;
ALTER TABLE keystone.rules ADD COLUMN IF NOT EXISTS checked_by text;
ALTER TABLE keystone.branches ADD COLUMN IF NOT EXISTS free_or_open_source text;
ALTER TABLE keystone.tools ADD COLUMN IF NOT EXISTS next_release text;
`;

export const PRODUCT_SET_TABLES = [
  'keystone.rules',
  'keystone.rule_standards',
  'keystone.standards',
  'keystone.kpis',
  'keystone.capabilities',
  'keystone.branches',
  'keystone.integrations',
  'keystone.components',
  'keystone.knowledge',
  'keystone.knowledge_mentions',
  'keystone.book_chapters',
  'keystone.plan_gaps',
  'keystone.rule_sources',
];

/** Rows per table (keys are table names). */
export function productSet(root, plan) {
  const read = (file) => readFileSync(path.join(root, file), 'utf8');
  const json = (file) => JSON.parse(read(file));
  const releaseOf = (card) => (card ? (plan.get(card)?.release ?? null) : null);
  const { rules, standards, integrations, capabilities: branches, toPlan } = matrices(root, plan);

  const rows = {};
  rows['keystone.rules'] = rules.map((r) => ({
    id: r.id,
    pack: r.id.split('-')[0],
    level: r.level ?? null,
    title: r.title,
    statement: r.statement,
    automated: (r.enforcement ?? []).some((e) => AUTOMATED.has(e.kind)),
    checked_by: (r.enforcement ?? []).some((e) => AUTOMATED.has(e.kind))
      ? 'Automated check'
      : 'Review or documentation',
    enforcement: [...new Set((r.enforcement ?? []).map((e) => e.kind))].join(', '),
    sources: (r.sources ?? []).join('; '),
  }));
  rows['keystone.rule_standards'] = standards.flatMap((s) =>
    s.matched.map((r) => ({ rule_id: r.id, standard: s.name, standard_group: s.group })),
  );
  rows['keystone.standards'] = standards.map((s) => ({
    id: s.id,
    name: s.name,
    standard_group: s.group,
    status: s.status,
    rules: s.matched.length,
    automated: s.automated.length,
    card: s.card ?? null,
    release: releaseOf(s.card),
  }));
  rows['keystone.kpis'] = json('catalogue/kpis.json').kpis.map((k) => ({
    id: k.id,
    family: k.family,
    name: k.name,
    question: k.question,
    formula: k.formula,
    better: k.better,
    target: k.target,
    status: k.keystone?.status ?? 'planned',
    ref: k.keystone?.ref ?? null,
  }));
  rows['keystone.capabilities'] = json('catalogue/capabilities.json').capabilities.map((c) => ({
    key: c.key,
    name: c.name,
    level: c.level ?? null,
    default_tool: c.defaultTool ?? null,
    module: c.module ?? null,
    status: c.status,
    card: c.card ?? null,
    release: releaseOf(c.card),
  }));
  rows['keystone.branches'] = branches.map((b) => ({
    key: b.key,
    name: b.name,
    branch_group: b.groupName,
    status: b.status,
    next_release: b.next ?? null,
    tools: b.tools.length,
    tools_built: b.built.length,
    free_option: b.free,
    free_or_open_source: b.free ? 'Yes' : 'No',
  }));
  rows['keystone.integrations'] = integrations.flatMap((c) =>
    c.options.map((o) => ({
      category: c.name,
      tool: o.tool,
      licence: licenceOf(o.licence),
      status: o.status,
      card: o.card ?? null,
      release: o.status === 'built' ? 'in' : releaseOf(o.card),
    })),
  );
  const manifest = (file) => {
    const t = read(file);
    const field = (n) => new RegExp(`${n}: '([^']{1,300})'`).exec(t)?.[1] ?? null;
    return { version: field('version'), status: field('status'), description: field('description') };
  };
  const modules = readdirSync(path.join(root, 'src/modules'))
    .filter((m) => existsSync(path.join(root, 'src/modules', m, 'module.ts')))
    .map((m) => ({ name: m, kind: 'module', ...manifest(`src/modules/${m}/module.ts`) }));
  const adapters = readdirSync(path.join(root, 'src/adapters'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .flatMap((kind) =>
      readdirSync(path.join(root, 'src/adapters', kind), { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => ({
          name: d.name,
          kind: `adapter: ${kind}`,
          version: null,
          status: 'built',
          description: null,
        })),
    );
  rows['keystone.components'] = [...modules, ...adapters];
  const knowledge = readdirSync(path.join(root, 'knowledge/sources'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => json(`knowledge/sources/${f}`));
  rows['keystone.knowledge'] = knowledge.map((k) => ({
    title: k.title,
    kind: k.kind,
    captured_at: k.capturedAt,
    words: k.words,
    tools: k.tools?.length ?? 0,
    kpis: k.kpis?.length ?? 0,
    terms: k.terms?.length ?? 0,
  }));
  const name = (x) => (typeof x === 'string' ? x : (x.name ?? x.term ?? x.id ?? JSON.stringify(x)));
  rows['keystone.knowledge_mentions'] = knowledge.flatMap((k) =>
    ['tools', 'kpis', 'terms'].flatMap((mention) =>
      (k[mention] ?? []).map((x) => ({ title: k.title, mention: mention.replace(/s$/, ''), name: name(x) })),
    ),
  );
  rows['keystone.book_chapters'] = readdirSync(path.join(root, 'docs/product'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const t = read(`docs/product/${f}`);
      return {
        file: f,
        title: /^# (.{1,200})$/m.exec(t)?.[1] ?? f,
        words: words(t),
        sections: (t.match(/^## /gm) ?? []).length,
      };
    });
  rows['keystone.plan_gaps'] = toPlan.map((gap) => ({ gap }));
  rows['keystone.rule_sources'] = rules.flatMap((r) =>
    (r.sources ?? []).map((source) => ({
      rule_id: r.id,
      pack: r.id.split('-')[0],
      source,
      origin: originOf(source),
    })),
  );
  return {
    rows,
    tools: (tool, branch) => ({
      licence_kind: licenceOf(tool.licence),
      next_release: branches.find((b) => b.name === branch)?.next ?? null,
    }),
  };
}

/** A small seeded generator, so the same data always gives the same forecast (ADR 0011). */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Monte Carlo release outlook: replays the observed daily throughput (cards completed per day,
 * zero days included) in random order, many times, until the open cards of each release — in
 * release order — are done. Returns the 50th, 85th and 95th percentile finish per release.
 */
export function releaseOutlook({
  dailyCompleted,
  releases,
  today,
  trials = 5000,
  seed = 20261012,
  horizon = 3650,
}) {
  const random = mulberry32(seed);
  const days = releases.map(() => []);
  const usable = dailyCompleted.length > 0 && dailyCompleted.some((n) => n > 0);
  if (usable)
    for (let t = 0; t < trials; t++) {
      let done = 0;
      let day = 0;
      let target = 0;
      for (const [i, r] of releases.entries()) {
        target += r.open;
        while (done < target && day < horizon) {
          done += dailyCompleted[Math.floor(random() * dailyCompleted.length)];
          day++;
        }
        days[i].push(day);
      }
    }
  const at = (list, p) => {
    if (!list.length) return null;
    const sorted = [...list].sort((a, b) => a - b);
    const offset = sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };
  return releases.map((r, i) => ({
    release: r.release,
    open: r.open,
    p50: r.open ? at(days[i], 0.5) : null,
    p85: r.open ? at(days[i], 0.85) : null,
    p95: r.open ? at(days[i], 0.95) : null,
    history_days: dailyCompleted.length,
  }));
}

const STOP = new Set([
  'a',
  'an',
  'and',
  'the',
  'of',
  'to',
  'for',
  'in',
  'on',
  'with',
  'by',
  'from',
  'is',
  'are',
  'every',
  'each',
  'its',
  'their',
  'keystone',
  'client',
  'clients',
]);
const terms = (text) =>
  new Set(
    String(text)
      .toLowerCase()
      .match(/[a-z0-9]{3,}/g)
      ?.filter((w) => !STOP.has(w)) ?? [],
  );
const overlap = (a, b) => {
  const x = terms(a);
  const y = terms(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  // One shared word ("api", "test") is coincidence, not the same scope.
  return shared < 2 ? 0 : shared / (Math.min(x.size, y.size) || 1);
};

/**
 * The decision inbox (#556): one row per decision the owner has to make, with a recommendation
 * reached by rules (ADR 0011) and a link to the detail. Proposed cards: merge when an accepted
 * card already covers most of the title, accept when ready and planned, defer when in the backlog,
 * review when not ready. Owner decisions, release dates, pull requests and research proposals
 * follow.
 */
export function decisionItems({
  issues,
  ownerDecisions,
  outlook,
  openPulls,
  proposals,
  repoUrl,
  grooming = [],
}) {
  const items = [];
  const accepted = issues.filter((i) => !i.proposed);
  const EFFORT = { XS: 0.1, S: 0.5, M: 1.5, L: 4, XL: 7 };
  const effortOf = (release) => {
    const cards = grooming.filter((g) => g.release === release && !g.proposed);
    return cards.length
      ? `${cards.length} groomed cards (proposals excluded), about ${Math.round(cards.reduce((n, g) => n + (EFFORT[g.size] ?? 0), 0))} days of effort; `
      : '';
  };
  for (const card of issues.filter((i) => i.proposed && i.state === 'open')) {
    const twin = accepted
      .map((a) => ({ a, score: overlap(card.title, a.title) }))
      .filter((x) => x.score >= 0.5)
      .sort((p, q) => q.score - p.score)[0];
    const ready = card.ready;
    const [recommendation, rationale] = twin
      ? ['merge', `#${twin.a.number} "${twin.a.title}" already covers most of it (${twin.a.state})`]
      : !ready
        ? ['review', 'not ready: summary, context or done-when missing']
        : card.release
          ? ['accept', `ready and planned for ${card.release}`]
          : ['defer', 'ready, in the backlog: decide when its release is scoped'];
    items.push({
      id: `proposed-${card.number}`,
      kind: 'Proposed card',
      item: `#${card.number} ${card.title}`,
      recommendation,
      rationale,
      source: card.source ?? 'agent proposal',
      link: `${repoUrl}/issues/${card.number}`,
      priority: 'P2',
    });
  }
  for (const d of ownerDecisions)
    items.push({
      id: `owner-${d.id}`,
      kind: 'Owner decision',
      item: `${d.id}: ${d.decision}`,
      recommendation: 'decide',
      rationale: `needed by ${d.needed_by}`,
      source: 'docs/product/plan.md',
      link: `${repoUrl}/blob/dev/docs/product/plan.md#owner-decisions-open`,
      priority: d.needed_by === 'any time' ? 'P2' : 'P3',
    });
  for (const r of outlook.filter((o) => o.open > 0))
    items.push({
      id: `release-${r.release}`,
      kind: 'Release date',
      item: `Target date for ${r.release} (${r.open} open card${r.open === 1 ? '' : 's'})`,
      recommendation: r.reliable
        ? `set ${r.p85}`
        : 'set a date; re-check the forecast after 14 days of history',
      rationale: `${effortOf(r.release)}${r.reliable ? `85% likely by ${r.p85} at the observed pace` : `forecast not reliable yet (${r.confidence})`}`,
      source: 'release outlook',
      link: `${repoUrl}/milestones`,
      priority: 'P2',
    });
  // Grooming (#558): new cards get a recommended release; Definition of Ready gaps are decisions too.
  for (const g of grooming.filter((x) => !x.proposed)) {
    if (g.release === 'none') {
      const peers = grooming.filter(
        (x) => !['none', 'backlog'].includes(x.release) && x.type === g.type && x.area === g.area,
      );
      const counts = peers.reduce((m, x) => m.set(x.release, (m.get(x.release) ?? 0) + 1), new Map());
      const release = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'backlog';
      items.push({
        id: `new-${g.number}`,
        kind: 'New card',
        item: `#${g.number} ${g.title}`,
        recommendation: `plan into ${release}`,
        rationale: counts.size
          ? `most cards of the same type and area are planned for ${release}`
          : 'no similar card is planned yet',
        source: 'grooming',
        link: `${repoUrl}/issues/${g.number}`,
        priority: 'P2',
      });
    } else if (g.gaps.length)
      items.push({
        id: `groom-${g.number}`,
        kind: 'Grooming',
        item: `#${g.number} ${g.title}`,
        recommendation: g.gaps.some((x) => x.startsWith('XL')) ? 'split' : 'complete the card',
        rationale: `Definition of Ready gaps: ${g.gaps.join(', ')}`,
        source: 'grooming',
        link: `${repoUrl}/issues/${g.number}`,
        priority: g.release === 'backlog' ? 'P3' : 'P2',
      });
  }
  for (const p of openPulls.filter((x) => !x.draft))
    items.push({
      id: `pull-${p.number}`,
      kind: 'Pull request',
      item: `#${p.number} ${p.title}`,
      recommendation: p.green ? 'merge' : 'review',
      rationale: p.green ? 'checks green' : 'checks pending or failing',
      source: 'GitHub',
      link: `${repoUrl}/pull/${p.number}`,
      priority: 'P2',
    });
  for (const r of proposals)
    items.push({
      id: `research-${r.file}`,
      kind: 'Research proposal',
      item: r.title,
      recommendation: r.failed ? 'recapture' : r.nothingNew ? 'drop' : 'review',
      rationale: r.failed
        ? `the source could not be read (${r.failed}); nothing was captured`
        : r.nothingNew
          ? 'nothing new: every term in it is already covered'
          : r.summary,
      source: 'knowledge intake',
      link: `${repoUrl}/blob/dev/knowledge/proposals/${r.file}`,
      priority: 'P3',
    });
  return items;
}

/** Research proposals (knowledge/proposals/*.md) as inbox input. */
export function readProposals(root) {
  const dir = path.join(root, 'knowledge/proposals');
  // An empty queue has no folder in git: no proposals.
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((file) => {
      const text = readFileSync(path.join(dir, file), 'utf8');
      const fresh = text.slice(text.indexOf('## New to the product book')).split('\n## ')[0];
      return {
        file,
        title: /^# Knowledge proposal: (.{1,300})$/m.exec(text)?.[1] ?? file,
        failed: /not captured: [^\n]{0,200}answered (\d{3})/.exec(text)?.[1]
          ? `answered ${/answered (\d{3})/.exec(text)[1]}`
          : null,
        nothingNew: /Nothing new/.test(fresh),
        summary: fresh
          .split('\n')
          .filter((l) => l.startsWith('- '))
          .map((l) => l.slice(2))
          .slice(0, 3)
          .join('; '),
      };
    });
}

/** What a recorded decision does on the board; anything else waits for the next session. */
export function planDecision(d, repoSlug) {
  const number = /^(?:proposed|pull)-(\d{1,6})$/.exec(d.id)?.[1];
  const note = d.note ? ` ${d.note}` : '';
  const target = /#(\d{1,6})/.exec(`${d.note ?? ''} ${d.rationale ?? ''}`)?.[1];
  if (d.kind === 'Proposed card' && d.choice === 'accept')
    return {
      say: `accept #${number}`,
      run: [['gh', ['issue', 'edit', number, '--repo', repoSlug, '--remove-label', 'proposed']]],
    };
  if (d.kind === 'Proposed card' && (d.choice === 'drop' || (d.choice === 'merge' && target)))
    return {
      say: d.choice === 'drop' ? `drop #${number}` : `merge #${number} into #${target}`,
      run: [
        [
          'gh',
          [
            'issue',
            'close',
            number,
            '--repo',
            repoSlug,
            '--reason',
            'not planned',
            '--comment',
            d.choice === 'drop'
              ? `Owner decision (Keystone 360): dropped.${note}`
              : `Owner decision (Keystone 360): merged into #${target}.${note}`,
          ],
        ],
      ],
    };
  if (d.kind === 'Proposed card' && d.choice === 'defer')
    return {
      say: `defer #${number}`,
      run: [
        [
          'gh',
          [
            'issue',
            'comment',
            number,
            '--repo',
            repoSlug,
            '--body',
            `Owner decision (Keystone 360): deferred.${note}`,
          ],
        ],
      ],
    };
  if (d.kind === 'Pull request' && d.choice === 'merge')
    return {
      say: `merge pull request #${number} if its checks are green`,
      run: [['gh', ['pr', 'merge', number, '--repo', repoSlug, '--squash', '--delete-branch']]],
      needsGreen: number,
    };
  if (d.kind === 'Release date' && d.choice === 'set date') {
    const date = /\d{4}-\d{2}-\d{2}/.exec(d.note ?? '')?.[0];
    const release = d.id.replace(/^release-/, '');
    if (!date) return { say: `release ${release}: no date in the note`, run: [] };
    return { say: `set ${release} due ${date}`, milestone: { release, due: `${date}T00:00:00Z` }, run: [] };
  }
  return { say: `${d.kind}: ${d.choice} — recorded for the next session`, run: [] };
}
