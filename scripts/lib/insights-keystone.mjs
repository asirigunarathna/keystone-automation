/**
 * Keystone's product set as rows for the insights store (#551): what the product book, the
 * matrices and the brochure say, as tables to chart and drill into — rules and the standards they
 * cite, KPIs, capabilities, modules and adapters, tools and SDLC stacks, knowledge intake, book
 * chapters and document versions. Pure reads of the repository; the plan comes from readPlan.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { AUTOMATED, licenceOf, matrices } from './matrices-data.mjs';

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
