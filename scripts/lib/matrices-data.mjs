/**
 * The data behind the Keystone matrices (#548), shared by the PDF (scripts/matrices.mjs) and the
 * live dashboards (scripts/insights.mjs): the plan (card → release), rules against standards,
 * adopter stacks per SDLC category, capabilities against tools, and the gaps to plan.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const LICENCES = [
  ['open-source', 'Open source'],
  ['free-tier', 'Free'],
  ['commercial', 'Commercial'],
];
export const AUTOMATED = new Set(['lint', 'check', 'gate', 'scaffold']);
export const licenceOf = (l) => (l === 'source-available' ? 'open-source' : l);

/** Card → { release, done } from docs/roadmap.md; with snapshot, also writes docs/matrices/plan.json. */
export function readPlan(root, { fromSnapshot = false, writeSnapshot = false } = {}) {
  const snapshot = path.join(root, 'docs/matrices/plan.json');
  const roadmapFile = path.join(root, 'docs/roadmap.md');
  const plan = new Map();
  if (fromSnapshot || !existsSync(roadmapFile)) {
    for (const [card, p] of Object.entries(
      existsSync(snapshot) ? JSON.parse(readFileSync(snapshot, 'utf8')) : {},
    ))
      plan.set(card, p);
    return plan;
  }
  let release = '';
  for (const line of readFileSync(roadmapFile, 'utf8').split('\n')) {
    if (line.startsWith('## '))
      release = /\((\d+\.\d+\.\d+)\)/.exec(line)?.[1] ?? (line.includes('Backlog') ? 'backlog' : '');
    const m = /^\| \[#(\d{1,6})\]\([^)]{1,200}\) \| ([^|]{1,40}) \|/.exec(line);
    if (m && release && !plan.has(`#${m[1]}`))
      plan.set(`#${m[1]}`, { release, done: m[2].trim() === 'Done' });
  }
  if (writeSnapshot)
    writeFileSync(
      snapshot,
      `${JSON.stringify(Object.fromEntries([...plan].sort(([a], [b]) => Number(a.slice(1)) - Number(b.slice(1)))), null, 0).replaceAll('},', '},\n')}\n`,
    );
  return plan;
}

/** The three matrices and the gaps to plan, from the catalogues and a plan. */
export function matrices(root, plan) {
  const read = (file) => readFileSync(path.join(root, file), 'utf8');
  const where = (card) => plan.get(card);
  /** "0.12.0 (#549)" for an open card, "in (#32)" for a done one, the card alone when unknown. */
  const planned = (card) => {
    const p = where(card);
    if (!p) return card;
    return p.done ? `in (${card})` : `${p.release} (${card})`;
  };

  // ---- 1. rule engine vs standards ----------------------------------------------------------

  const rules = readdirSync(path.join(root, 'rules'))
    .filter((f) => f.endsWith('.json'))
    .flatMap((f) => {
      const d = JSON.parse(read(`rules/${f}`));
      return d.rules ?? d;
    });
  const standards = JSON.parse(read('catalogue/standards.json')).standards.map((s) => {
    const matched = rules.filter((r) =>
      (r.sources ?? []).some((src) => s.match.some((m) => String(src).includes(m))),
    );
    const automated = matched.filter((r) => (r.enforcement ?? []).some((e) => AUTOMATED.has(e.kind)));
    const status = automated.length
      ? 'enforced'
      : matched.length
        ? 'guided'
        : s.card
          ? 'planned'
          : 'not planned';
    return { ...s, matched, automated, status };
  });

  // ---- 2. adopter stacks across the SDLC ----------------------------------------------------

  const integrations = JSON.parse(read('catalogue/integrations.json')).categories.map((c) => {
    const options = c.options ?? [];
    const built = options.filter((o) => o.status === 'built');
    const freeBuilt = built.some((o) => licenceOf(o.licence) !== 'commercial');
    return { ...c, options, built, freeBuilt };
  });

  // ---- 3. capabilities vs tools -------------------------------------------------------------

  const landscape = JSON.parse(read('catalogue/landscape.json'));
  const capabilities = landscape.branches.map((b) => {
    const cards = (b.cards ?? []).map((c) => ({ card: c, ...where(c) }));
    const open = cards.filter((c) => c.release && !c.done);
    const next = open
      .map((c) => c.release)
      .sort(
        (a, b2) =>
          (a === 'backlog') - (b2 === 'backlog') || a.localeCompare(b2, undefined, { numeric: true }),
      )[0];
    const built = b.tools.filter((t) => t.status === 'built');
    const free = b.tools.some((t) => licenceOf(t.licence) !== 'commercial');
    const status = built.length ? 'in' : open.length ? 'planned' : cards.length ? 'in' : 'needs a card';
    return {
      ...b,
      groupName: landscape.groups.find((g) => g.key === b.group)?.name ?? b.group,
      cards,
      open,
      next,
      built,
      free,
      status,
    };
  });

  // ---- what to add to the plan --------------------------------------------------------------

  const toPlan = [
    ...standards
      .filter((s) => s.status === 'not planned')
      .map((s) => `Standard without rules or a card: ${s.name}`),
    ...integrations
      .filter((c) => !c.freeBuilt && !c.options.some((o) => licenceOf(o.licence) !== 'commercial'))
      .map((c) => `Stack category without an open-source or free option: ${c.name}`),
    ...integrations
      .filter((c) => c.options.some((o) => o.status === 'planned' && !o.card))
      .map((c) => `Planned option without a card in ${c.name}`),
    ...capabilities
      .filter((c) => c.status === 'needs a card')
      .map((c) => `Capability without a card: ${c.name}`),
    ...capabilities
      .filter((c) => !c.free)
      .map((c) => `Capability without an open-source or free tool: ${c.name}`),
  ];
  return { rules, standards, integrations, capabilities, toPlan, planned, where, landscape };
}
