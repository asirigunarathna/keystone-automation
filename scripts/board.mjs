/**
 * Work tracking on the Keystone board (GitHub Project), via the gh CLI.
 *
 *   npm run board -- card --title "…" --summary "…" --type module-new[,research] --track Product \
 *                         --milestone "M2 · API depth and agents (0.4.0)" [--area module] \
 *                         [--status "Not Started"] [--priority P0|P1|P2] [--size XS|S|M|L|XL] \
 *                         [--parent <issue>] [--blocked-by 22,54] [--tech] [--proposed] \
 *                         [--context "…"] [--done "…"]
 *   npm run board -- status <issue> "In Progress"
 *   npm run roadmap            # writes docs/roadmap.md locally (git-ignored) from the live board
 *   npm run board -- pending       # every card in review awaits the owner's sign-off (Decision: Pending)
 *   npm run board -- decisions     # the owner's Decision field and one-word comments (Go!) to act on
 *   npm run board -- feed [file]   # the board as JSON for the control room (default ~/.keystone/logs/board.json)
 *
 * Hierarchy (docs/work-policy.md): workstream (epic) → card → tech task (--tech, with --parent
 * set to the card). Every card has a parent workstream.
 *
 * Status changes after creation are automatic (.github/workflows/board-sync.yml); use `status`
 * only for moves no event expresses, such as Hold.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  attachChild,
  blockedBy,
  board,
  cardItem,
  gh,
  option,
  boardFeed,
  markPending,
  ownerDecisions,
  renderRoadmap,
  root,
  setField,
  setStatus,
  syncPlan,
} from './lib/board.mjs';

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

function flags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    out[key] = next === undefined || next.startsWith('--') ? true : (i++, next);
  }
  return out;
}

function card(f) {
  for (const k of ['title', 'summary', 'type', 'track', 'milestone'])
    if (!f[k] || f[k] === true) fail(`--${k} is required`);
  const status = f.status ?? 'Not Started';
  option('status', status);
  option('track', f.track);

  const labels = String(f.type)
    .split(',')
    .map((t) => `type:${t.trim()}`);
  if (f.area)
    labels.push(
      ...String(f.area)
        .split(',')
        .map((a) => `area:${a.trim()}`),
    );
  if (f.proposed) labels.push('proposed');
  if (f.tech) labels.push('tech-task');
  if (f.priority) option('priority', f.priority);
  if (f.size) option('size', f.size);

  const body = [
    `**Summary:** ${f.summary}`,
    `**Track:** ${f.track}`,
    f.context && f.context !== true ? `\n**Context:** ${f.context}` : '',
    f.done && f.done !== true ? `\n**Done when:** ${f.done}` : '',
    f.proposed ? '\n_Proposed: awaiting owner approval. Remove the `proposed` label to accept._' : '',
  ]
    .filter(Boolean)
    .join('\n');

  const url = gh(
    'issue',
    'create',
    '--repo',
    board.repo,
    '--title',
    f.title,
    '--body',
    body,
    '--label',
    labels.join(','),
    '--milestone',
    f.milestone,
  );
  const number = Number(url.split('/').pop());
  const { itemId } = cardItem(number);
  setField(itemId, 'status', status);
  setField(itemId, 'summary', f.summary);
  setField(itemId, 'track', f.track);
  if (f.priority) setField(itemId, 'priority', f.priority);
  if (f.size) setField(itemId, 'size', f.size);
  if (f.parent) attachChild(Number(f.parent), number);
  const synced =
    f.parent && !f.tech
      ? syncPlan(number, Number(f.parent), { title: f.title, labels, milestone: f.milestone })
      : [];
  for (const b of String(f['blocked-by'] ?? '')
    .split(',')
    .filter((x) => x && x !== 'true'))
    blockedBy(number, Number(b));
  if (status === 'Done') gh('issue', 'close', url, '--reason', 'completed');
  console.log(`${url} · ${status} · ${f.track}${synced.length ? ` · synced ${synced.join(', ')}` : ''}`);
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'card') card(flags(rest));
else if (command === 'status') {
  if (!rest[0] || !rest[1]) fail('Usage: npm run board -- status <issue> "<Status>"');
  option('status', rest[1]);
  if (!setStatus(Number(rest[0]), rest[1])) fail(`#${rest[0]} is not an issue`);
  console.log(`#${rest[0]} → ${rest[1]}`);
} else if (command === 'roadmap') {
  writeFileSync(path.join(root, 'docs/roadmap.md'), renderRoadmap());
  console.log('docs/roadmap.md updated from the board');
} else if (command === 'pending') {
  const marked = markPending();
  for (const c of marked)
    console.log(`#${c.number} ${c.cleared ? 'answered, Pending cleared' : 'Pending'} · ${c.title}`);
  console.log(`${marked.filter((c) => !c.cleared).length} card(s) in review now await the owner's sign-off`);
} else if (command === 'decisions') {
  for (const d of ownerDecisions())
    console.log(`#${d.number} ${d.decision.padEnd(6)} (${d.from}) ${d.title}`);
} else if (command === 'feed') {
  const file = rest[0] ?? path.join(os.homedir(), '.keystone/logs/board.json');
  mkdirSync(path.dirname(file), { recursive: true });
  const feed = boardFeed();
  writeFileSync(file, JSON.stringify(feed));
  console.log(`board feed: ${feed.cards.length} cards → ${file}`);
} else fail('Commands: card, status, roadmap, pending, decisions, feed');
