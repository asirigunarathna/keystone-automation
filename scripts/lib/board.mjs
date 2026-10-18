/**
 * Keystone board (GitHub Project) operations over the gh CLI. Shared by the local CLI
 * (scripts/board.mjs) and the Actions event handler (scripts/board-sync.mjs).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tool } from './bin.mjs';

export const root = path.resolve(import.meta.dirname, '../..');
export const board = JSON.parse(readFileSync(path.join(root, '.github/board.json'), 'utf8'));
export const STATUSES = Object.keys(board.fields.status.options);
export const TRACKS = Object.keys(board.fields.track.options);

export const gh = (...args) => execFileSync(tool('gh'), args, { cwd: root, encoding: 'utf8' }).trim();
const graphql = (query, vars = {}) => {
  const args = ['api', 'graphql', '-f', `query=${query}`];
  for (const [k, v] of Object.entries(vars)) args.push(typeof v === 'number' ? '-F' : '-f', `${k}=${v}`);
  return JSON.parse(gh(...args)).data;
};

export function option(field, name) {
  const id = board.fields[field].options[name];
  if (!id)
    throw new Error(
      `Unknown ${field} "${name}". Use one of: ${Object.keys(board.fields[field].options).join(', ')}`,
    );
  return id;
}

/** The card's board item, adding the issue to the board when it is not on it yet. */
export function cardItem(number) {
  const [owner, name] = board.repo.split('/');
  const data = graphql(
    `
      query ($owner: String!, $name: String!, $number: Int!) {
        repository(owner: $owner, name: $name) {
          issueOrPullRequest(number: $number) {
            __typename
            ... on Issue {
              id
              state
              labels(first: 30) {
                nodes {
                  name
                }
              }
              body
              projectItems(first: 10) {
                nodes {
                  id
                  project {
                    id
                  }
                  status: fieldValueByName(name: "Status") {
                    ... on ProjectV2ItemFieldSingleSelectValue {
                      name
                    }
                  }
                  summary: fieldValueByName(name: "Summary") {
                    ... on ProjectV2ItemFieldTextValue {
                      text
                    }
                  }
                  track: fieldValueByName(name: "Track") {
                    ... on ProjectV2ItemFieldSingleSelectValue {
                      name
                    }
                  }
                }
              }
            }
          }
        }
      }
    `,
    { owner, name, number },
  );
  const issue = data.repository.issueOrPullRequest;
  if (!issue || issue.__typename !== 'Issue') return undefined;
  let item = issue.projectItems.nodes.find((n) => n.project.id === board.projectId);
  if (!item) {
    const id = gh(
      'project',
      'item-add',
      String(board.projectNumber),
      '--owner',
      board.owner,
      '--url',
      `https://github.com/${board.repo}/issues/${number}`,
      '--format',
      'json',
      '--jq',
      '.id',
    );
    item = { id, status: null, summary: null, track: null };
  }
  return {
    number,
    itemId: item.id,
    state: issue.state,
    body: issue.body ?? '',
    labels: issue.labels.nodes.map((l) => l.name),
    status: item.status?.name ?? null,
    summary: item.summary?.text ?? null,
    track: item.track?.name ?? null,
  };
}

/** Fields only the owner sets, on GitHub; scripts read them and never write them. */
export const OWNER_FIELDS = new Map([['decision', new Set(['Pending'])]]);

/**
 * Scripts may only ask on owner fields: Decision "Pending" means the card awaits the owner's
 * sign-off; Go, Review, Rework, Hold and Cancel are the owner's answers.
 */
export function guardOwnerField(field, value) {
  if (OWNER_FIELDS.has(field) && !OWNER_FIELDS.get(field).has(value))
    throw new Error(`${field} ${value} is the owner's call: set it on the board, not from a script`);
}

export function setField(itemId, field, value) {
  guardOwnerField(field, value);
  const args = [
    'project',
    'item-edit',
    '--id',
    itemId,
    '--project-id',
    board.projectId,
    '--field-id',
    board.fields[field].id,
  ];
  if (board.fields[field].options) args.push('--single-select-option-id', option(field, value));
  else args.push('--text', value);
  gh(...args);
}

/** Makes `child` a sub-issue of `parent` (workstream → card → tech task). */
export function attachChild(parent, child) {
  const id = gh('api', `repos/${board.repo}/issues/${child}`, '--jq', '.id');
  gh('api', '-X', 'POST', `repos/${board.repo}/issues/${parent}/sub_issues`, '-F', `sub_issue_id=${id}`);
}

/** Records that `number` cannot finish before `blocker` (GitHub issue dependencies). */
export function blockedBy(number, blocker) {
  const id = gh('api', `repos/${board.repo}/issues/${blocker}`, '--jq', '.id');
  gh(
    'api',
    '-X',
    'POST',
    `repos/${board.repo}/issues/${number}/dependencies/blocked_by`,
    '-F',
    `issue_id=${id}`,
  );
}

const slug = (t) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .split('-')
    .slice(0, 5)
    .join('-');
const BUILDS = /module|adapter|generator|runner/;
const kindOf = (labels) =>
  labels.some((l) => BUILDS.test(l))
    ? 'feat'
    : labels.includes('type:docs')
      ? 'docs'
      : labels.some((l) => /type:(job|infra|config)/.test(l))
        ? 'ci'
        : 'feat';

/** The delivery-ticket row for a card: its branch, merge target and release (#205). */
export function deliveryRow(number, { title, labels, milestone }) {
  const release = milestone?.match(/\((\d+\.\d+\.\d+)\)/)?.[1] ?? 'unscheduled';
  return `| #${number} | \`${kindOf(labels)}/${number}-${slug(title)}\` | dev (squash) | ${release} | |`;
}

/** Adds a row to a delivery ticket body before its "Done when" line; unchanged if the card is listed. */
export function withDeliveryRow(body, number, row) {
  if (body.includes(`| #${number} |`)) return body;
  return body.includes('\n\n**Done when:**')
    ? body.replace('\n\n**Done when:**', `\n${row}\n\n**Done when:**`)
    : `${body}\n${row}`;
}

export function syncPlan(number, parent, { title, labels, milestone }) {
  const synced = [];
  const kids = JSON.parse(gh('api', `repos/${board.repo}/issues/${parent}/sub_issues`));
  const delivery = kids.find((k) => k.labels.some((l) => l.name === 'delivery'));
  if (delivery) {
    const body = gh('api', `repos/${board.repo}/issues/${delivery.number}`, '--jq', '.body');
    const updated = withDeliveryRow(body, number, deliveryRow(number, { title, labels, milestone }));
    if (updated !== body)
      gh('api', '-X', 'PATCH', `repos/${board.repo}/issues/${delivery.number}`, '-f', `body=${updated}`);
    blockedBy(delivery.number, number);
    synced.push(`delivery #${delivery.number}`);
  }
  if (milestone && milestone !== 'Backlog') {
    const releases = JSON.parse(
      gh('api', `repos/${board.repo}/issues?labels=release&state=open&per_page=50`),
    ).filter((i) => i.milestone?.title === milestone);
    for (const r of releases) {
      blockedBy(r.number, number);
      synced.push(`release #${r.number}`);
    }
  }
  return synced;
}

export function setStatus(number, status) {
  const card = cardItem(number);
  if (!card) return undefined;
  if (card.status !== status) setField(card.itemId, 'status', status);
  return card;
}

/** All board items (issues and PRs) with their field values. */
export function listItems() {
  return JSON.parse(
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
  ).items;
}

/**
 * The board as data for the control room (#640): every issue card with its status, milestone, labels,
 * summary and link. Read-only; one item-list call, so callers refresh it sparingly (shared API quota).
 */
export function boardFeed() {
  const items = listItems();
  const cards = items
    .filter((i) => i.content?.type === 'Issue')
    .map((i) => ({
      number: i.content.number,
      title: i.content.title,
      summary: i.summary ?? i.content.body?.match(/\*\*Summary:\*\* (.*)/)?.[1] ?? '',
      status: i.status ?? 'Not Started',
      milestone: i.milestone?.title ?? 'No milestone',
      labels: i.labels ?? [],
      url: i.content.url,
      track: i.track ?? null,
      priority: i.priority ?? null,
      size: i.size ?? null,
      decision: i.decision ?? null,
    }));
  // Each milestone's exit criteria and due date, for the pane's milestone summary.
  const milestones = Object.values(
    Object.fromEntries(
      items
        .filter((i) => i.milestone?.title)
        .map((i) => [
          i.milestone.title,
          {
            title: i.milestone.title,
            description: i.milestone.description ?? '',
            due: i.milestone.dueOn ?? null,
          },
        ]),
    ),
  );
  return { at: new Date().toISOString(), statuses: STATUSES, milestones, cards };
}

/** A "Go!" style comment from the owner, read as a decision (Go, Review, Rework, Hold, Cancel). */
export const commentDecision = (body) =>
  /^\s*(go|review|rework|hold|cancel)\b[\s!.]*$/i
    .exec(body.split('\n')[0])?.[1]
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase()) ?? null;

/**
 * The owner's decisions waiting for action: the Decision field on every card, and on proposed cards
 * a one-word comment by the owner ("Go!"). The latest wins; agents act on these and never set them.
 */
export function ownerDecisions(items = listItems()) {
  const out = new Map();
  for (const i of items)
    if (i.decision && i.decision !== 'Pending' && i.content?.type === 'Issue')
      out.set(i.content.number, {
        number: i.content.number,
        title: i.content.title,
        decision: i.decision,
        from: 'field',
      });
  const proposed = JSON.parse(
    gh(
      'api',
      `repos/${board.repo}/issues?labels=proposed&state=open&per_page=100`,
      '--jq',
      '[.[] | select(.comments > 0) | {number, title}]',
    ),
  );
  for (const p of proposed) {
    const said = JSON.parse(
      gh(
        'api',
        `repos/${board.repo}/issues/${p.number}/comments?per_page=100`,
        '--jq',
        `[.[] | select(.user.login == "${board.owner}") | .body]`,
      ),
    )
      .map(commentDecision)
      .filter(Boolean)
      .at(-1);
    if (said && !out.has(p.number)) out.set(p.number, { ...p, decision: said, from: 'comment' });
  }
  return [...out.values()].sort((a, b) => a.number - b.number);
}

/**
 * Asks the owner to sign off every card in review: Decision becomes Pending unless the owner has
 * already answered. Returns the cards marked.
 */
export function markPending(items = listItems()) {
  const marked = [];
  // The owner answered by moving the card on (with comments): the request is withdrawn.
  for (const i of items)
    if (i.content?.type === 'Issue' && i.decision === 'Pending' && i.status !== 'In Review') {
      gh(
        'project',
        'item-edit',
        '--id',
        i.id,
        '--project-id',
        board.projectId,
        '--field-id',
        board.fields.decision.id,
        '--clear',
      );
      marked.push({ number: i.content.number, title: i.content.title, cleared: true });
    }
  for (const i of items)
    if (i.content?.type === 'Issue' && i.status === 'In Review' && !i.decision) {
      setField(i.id, 'decision', 'Pending');
      marked.push({ number: i.content.number, title: i.content.title });
    }
  return marked;
}

/** Bird's-eye roadmap as Markdown: Now, then each milestone in order, Backlog last. */
export function renderRoadmap() {
  const items = listItems();
  const milestones = JSON.parse(gh('api', `repos/${board.repo}/milestones?state=all&per_page=100`));
  const cards = items.filter((i) => i.content?.type === 'Issue');
  const count = (list, s) => list.filter((i) => i.status === s).length;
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
    ...[...list]
      .sort(
        (a, b) =>
          STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.content.number - b.content.number,
      )
      .map(row),
  ];

  const now = cards.filter((i) => ['In Progress', 'In Review', 'Hold'].includes(i.status));
  const lines = [
    '# Roadmap',
    '',
    `Generated from the [Keystone board](${board.url}). Card statuses on the board are live; this summary is rebuilt every six hours (\`npm run roadmap\` for an up-to-the-minute local copy).`,
    '',
    `**${cards.length} cards** · ${STATUSES.map((s) => `${s} ${count(cards, s)}`).join(' · ')}`,
    '',
    '## Now',
    '',
    ...(now.length ? table(now) : ['Nothing in progress.']),
  ];
  // M1…Mn in order, then anything unnumbered (Backlog) last.
  const rank = (t) => (/^M\d/.test(t) ? t : `~${t}`);
  for (const m of milestones.sort((a, b) => (rank(a.title) < rank(b.title) ? -1 : 1))) {
    const list = cards.filter((i) => i.milestone?.title === m.title);
    if (!list.length) continue;
    lines.push('', `## ${m.title} — ${count(list, 'Done')}/${list.length} done`, '');
    if (m.description) lines.push(m.description, '');
    lines.push(...table(list));
  }
  const loose = cards.filter((i) => !i.milestone?.title);
  if (loose.length) lines.push('', '## No milestone', '', ...table(loose));
  lines.push(
    '',
    '## Legend',
    '',
    '- **Status:** Not Started → In Progress → In Review → Hold → Done.',
    '- **Track:** Product (capabilities) · Platform (core, adapters, infra) · Delivery (client engagements) · Governance (rules, research, releases).',
    '- **Type:** architecture, module-new, module-update, adapter, refactor, design-pattern, structure, config, research, selection, docs, infra, process, test, release.',
    '- 🟧 **proposed:** suggested by the agent, awaiting owner approval.',
  );
  return `${lines.join('\n')}\n`;
}

export function publishRoadmap(markdown = renderRoadmap()) {
  gh('project', 'edit', String(board.projectNumber), '--owner', board.owner, '--readme', markdown);
  return markdown;
}
