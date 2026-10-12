/**
 * Backlog grooming (#558): every open card checked against the Definition of Ready
 * (docs/work-policy.md) — summary, context, done-when, type and area labels, track, milestone,
 * priority, size, not XL, not proposed — plus likely duplicates and stalled work, per release.
 *
 *   npm run groom            write reports/grooming.md and reports/grooming.json (local)
 *
 * Deterministic (ADR 0011); one board read and REST issue pages. The insights loader shows the
 * findings in Keystone 360 so the owner can decide what to fix, merge or drop.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { board, gh, listItems } from './lib/board.mjs';

const root = path.resolve(import.meta.dirname, '..');
const STOP = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'every',
  'each',
  'its',
  'their',
  'keystone',
  'client',
  'clients',
  'a',
  'an',
  'of',
  'to',
  'in',
  'on',
  'by',
  'is',
  'are',
]);
// Words the card templates share ('… at parity: native … with the carved engine') are not scope.
const TEMPLATE = new Set([
  'parity',
  'carved',
  'engine',
  'native',
  'reporter',
  'plugin',
  'tool',
  'tools',
  'join',
  'peer',
  'peers',
]);
const words = (t) =>
  new Set(
    String(t)
      .toLowerCase()
      .match(/[a-z0-9]{3,}/g)
      ?.filter((w) => !STOP.has(w) && !TEMPLATE.has(w)) ?? [],
  );
const similar = (a, b) => {
  const x = words(a);
  const y = words(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared < 3 ? 0 : shared / Math.min(x.size, y.size);
};
const releaseOf = (milestone) =>
  /\((\d+\.\d+\.\d+)\)/.exec(milestone ?? '')?.[1] ?? (milestone ? 'backlog' : null);
const order = (r) =>
  r && r !== 'backlog'
    ? r
        .split('.')
        .map(Number)
        .reduce((n, x) => n * 1000 + x, 0)
    : Infinity;

/** Definition of Ready gaps for one card. */
export function readiness(card) {
  const gaps = [];
  const body = card.body ?? '';
  if (!/\*\*Summary:\*\*/.test(body) && !card.summary) gaps.push('summary');
  if (!/\*\*Context:\*\*/.test(body)) gaps.push('context');
  if (!/\*\*Done when:\*\*/.test(body)) gaps.push('done-when');
  if (!card.labels.some((l) => l.startsWith('type:'))) gaps.push('type label');
  if (!card.labels.some((l) => l.startsWith('area:'))) gaps.push('area label');
  if (!card.track) gaps.push('track');
  if (!card.milestone) gaps.push('milestone');
  if (!card.priority) gaps.push('priority');
  if (!card.size) gaps.push('size');
  if (card.size === 'XL') gaps.push('XL: split before work starts');
  return gaps;
}

function main() {
  const fields = new Map(
    listItems()
      .filter((i) => i.content?.type === 'Issue')
      .map((i) => [
        i.content.number,
        { status: i.status, summary: i.summary, track: i.track, priority: i.priority, size: i.size },
      ]),
  );
  const issues = [];
  for (let page = 1; page <= 10; page++) {
    const batch = JSON.parse(gh('api', `repos/${board.repo}/issues?state=open&per_page=100&page=${page}`));
    issues.push(...batch.filter((i) => !i.pull_request));
    if (batch.length < 100) break;
  }
  const cards = issues.map((i) => ({
    number: i.number,
    title: i.title,
    body: i.body,
    labels: i.labels.map((l) => l.name),
    milestone: i.milestone?.title ?? null,
    release: releaseOf(i.milestone?.title),
    updated: i.updated_at,
    ...fields.get(i.number),
  }));
  // Workstreams and their delivery tickets are containers in the hierarchy, not cards (docs/work-policy.md).
  const handoff = (c) =>
    /^Next session/i.test(c.title) ||
    /^WS[\d-]/.test(c.title) ||
    c.labels.includes('release') ||
    c.labels.includes('delivery');
  const rows = cards
    .filter((c) => !handoff(c))
    .map((c) => {
      const twin = cards
        .filter((o) => o.number !== c.number && !handoff(o))
        .map((o) => ({ o, s: similar(c.title, o.title) }))
        .filter((x) => x.s >= 0.6)
        .sort((a, b) => b.s - a.s)[0]?.o;
      const stalled = c.status === 'In Progress' && Date.now() - new Date(c.updated) > 7 * 864e5;
      return {
        number: c.number,
        title: c.title,
        release: c.release ?? 'none',
        status: c.status ?? 'not on board',
        priority: c.priority ?? null,
        size: c.size ?? null,
        type: c.labels.find((l) => l.startsWith('type:')) ?? null,
        area: c.labels.find((l) => l.startsWith('area:')) ?? null,
        proposed: c.labels.includes('proposed'),
        gaps: readiness(c),
        duplicateOf: twin ? twin.number : null,
        stalled,
      };
    })
    .sort((a, b) => order(a.release) - order(b.release) || a.number - b.number);
  const ready = rows.filter((r) => !r.proposed && !r.gaps.length);
  const md = [
    '# Backlog grooming',
    '',
    `${rows.length} open cards: ${ready.length} ready, ${rows.filter((r) => r.gaps.length).length} with Definition of Ready gaps, ${rows.filter((r) => r.proposed).length} proposed, ${rows.filter((r) => r.duplicateOf).length} possible duplicates, ${rows.filter((r) => r.stalled).length} stalled.`,
    '',
    '| Release | Card | Status | P | Size | Gaps | Note |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(
      (r) =>
        `| ${r.release} | #${r.number} ${r.title.replaceAll('|', '/')} | ${r.status} | ${r.priority ?? ''} | ${r.size ?? ''} | ${r.gaps.join(', ')} | ${[r.proposed ? 'proposed' : '', r.duplicateOf ? `duplicate of #${r.duplicateOf}?` : '', r.stalled ? 'stalled 7+ days' : ''].filter(Boolean).join('; ')} |`,
    ),
    '',
  ].join('\n');
  mkdirSync(path.join(root, 'reports'), { recursive: true });
  writeFileSync(path.join(root, 'reports/grooming.md'), md);
  writeFileSync(
    path.join(root, 'reports/grooming.json'),
    `${JSON.stringify({ at: new Date().toISOString(), cards: rows }, null, 2)}\n`,
  );
  console.log(md.split('\n')[2]);
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) main();
