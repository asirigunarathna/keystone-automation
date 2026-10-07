/**
 * Work tracking on the Keystone board (GitHub Project), via the gh CLI.
 *
 *   npm run board -- card --title "…" --summary "…" --type module-new[,research] --track Product \
 *                         --milestone "M2 · API depth and agents (0.4.0)" [--area module] \
 *                         [--status "Not Started"] [--proposed] [--context "…"] [--done "…"]
 *   npm run board -- status <issue> "In Progress"
 *   npm run roadmap            # regenerates docs/roadmap.md from the board
 *
 * Every card carries a one-sentence summary (board field + first line of the issue), type and
 * area labels, a track and a milestone, so any session can rebuild context from the board alone.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const board = JSON.parse(readFileSync(path.join(root, '.github/board.json'), 'utf8'));
const gh = (...args) => execFileSync('gh', args, { cwd: root, encoding: 'utf8' }).trim();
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

function option(field, name) {
  const id = board.fields[field].options[name];
  if (!id)
    fail(`Unknown ${field} "${name}". Use one of: ${Object.keys(board.fields[field].options).join(', ')}`);
  return id;
}

function setField(itemId, field, value) {
  const args = ['project', 'item-edit', '--id', itemId, '--project-id', board.projectId];
  args.push('--field-id', board.fields[field].id);
  if (board.fields[field].options) args.push('--single-select-option-id', option(field, value));
  else args.push('--text', value);
  gh(...args);
}

function itemFor(issueUrl) {
  return gh(
    'project',
    'item-add',
    String(board.projectNumber),
    '--owner',
    board.owner,
    '--url',
    issueUrl,
    '--format',
    'json',
    '--jq',
    '.id',
  );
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

  const body = [
    `**Summary:** ${f.summary}`,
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
  const item = itemFor(url);
  setField(item, 'status', status);
  setField(item, 'summary', f.summary);
  setField(item, 'track', f.track);
  if (status === 'Done') gh('issue', 'close', url, '--reason', 'completed');
  console.log(`${url} · ${status} · ${f.track}`);
}

function status(issue, value) {
  if (!issue || !value) fail('Usage: npm run board -- status <issue> "<Status>"');
  const url = `https://github.com/${board.repo}/issues/${issue}`;
  setField(itemFor(url), 'status', value);
  console.log(`#${issue} → ${value}`);
}

function roadmap() {
  const { items } = JSON.parse(
    gh(
      'project',
      'item-list',
      String(board.projectNumber),
      '--owner',
      board.owner,
      '--limit',
      '500',
      '--format',
      'json',
    ),
  );
  const milestones = JSON.parse(gh('api', `repos/${board.repo}/milestones?state=all&per_page=100`));
  const order = Object.keys(board.fields.status.options);
  const byMilestone = new Map(milestones.map((m) => [m.title, []]));
  const noMilestone = [];
  for (const it of items) {
    if (it.content?.type !== 'Issue') continue;
    (byMilestone.get(it.milestone?.title) ?? noMilestone).push(it);
  }

  const count = (list, s) => list.filter((i) => i.status === s).length;
  const cards = items.filter((i) => i.content?.type === 'Issue');
  const row = (i) => {
    const types =
      i.labels
        ?.filter((l) => l.startsWith('type:'))
        .map((l) => l.slice(5))
        .join(', ') ?? '';
    const flag = i.labels?.includes('proposed') ? ' 🟧 proposed' : '';
    return `| [#${i.content.number}](${i.content.url}) | ${i.status ?? '—'} | ${i.summary ?? i.title}${flag} | ${types} | ${i.track ?? '—'} |`;
  };
  const table = (list) => [
    '| Card | Status | Summary | Type | Track |',
    '| ---- | ------ | ------- | ---- | ----- |',
    ...list
      .sort(
        (a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.content.number - b.content.number,
      )
      .map(row),
  ];

  const now = cards.filter((i) => ['In Progress', 'In Review', 'Hold'].includes(i.status));
  const lines = [
    '# Roadmap',
    '',
    `Generated from the [Keystone board](${board.url}) by \`npm run roadmap\`. Do not edit by hand; change the cards.`,
    '',
    `**${cards.length} cards** · ${order.map((s) => `${s} ${count(cards, s)}`).join(' · ')}`,
    '',
    '## Now',
    '',
    ...(now.length ? table(now) : ['Nothing in progress.']),
  ];
  // M1…Mn in order, then anything unnumbered (Backlog) last.
  const rank = (t) => (/^M\d/.test(t) ? t : `~${t}`);
  for (const m of milestones.sort((a, b) => (rank(a.title) < rank(b.title) ? -1 : 1))) {
    const list = byMilestone.get(m.title);
    if (!list.length) continue;
    const done = count(list, 'Done');
    lines.push(
      '',
      `## ${m.title} — ${done}/${list.length} done`,
      '',
      m.description ? `${m.description}\n` : '',
      ...table(list),
    );
  }
  if (noMilestone.length) lines.push('', '## No milestone', '', ...table(noMilestone));
  lines.push(
    '',
    '## Legend',
    '',
    '- **Status:** Not Started → In Progress → In Review → Hold → Done (board field).',
    '- **Track:** Product (capabilities) · Platform (core, adapters, infra) · Delivery (client engagements) · Governance (rules, research, releases).',
    '- **Type:** architecture, module-new, module-update, adapter, refactor, design-pattern, structure, config, research, selection, docs, infra, process, test, release.',
    '- 🟧 **proposed:** suggested by the agent, awaiting owner approval.',
  );
  writeFileSync(
    path.join(root, 'docs/roadmap.md'),
    `${lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n')}\n`,
  );
  console.log(`docs/roadmap.md: ${cards.length} cards`);
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'card') card(flags(rest));
else if (command === 'status') status(rest[0], rest[1]);
else if (command === 'roadmap') roadmap();
else fail('Commands: card, status, roadmap');
