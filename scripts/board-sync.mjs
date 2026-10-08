/**
 * Keeps board cards in step with the work, whoever does it. Runs in Actions on issue, pull request
 * and push events (.github/workflows/board-sync.yml); `reconcile` repairs drift on a schedule.
 *
 *   issue opened           → on the board, Not Started; Summary, Track and type filled from the body
 *   issue edited           → Summary refreshed from the body
 *   issue closed           → Done (completed) or removed from the board (not planned)
 *   issue reopened         → In Progress
 *   branch push            → cards named in the branch (feat/68-…) or commits (#68) → In Progress
 *   PR opened / ready      → referenced cards → In Review (draft → In Progress)
 *   PR merged              → "Closes #n" cards → Done and closed; "Part of #n" → In Progress
 *   PR closed unmerged     → referenced cards → In Progress
 *
 * Done is never moved backwards except by reopening. Starting a proposed card accepts it.
 *
 * Cost: event runs touch only the cards they name. The roadmap readme is rebuilt every six hours
 * and on demand (workflow_dispatch); drift repair runs once a day.
 */
import { readFileSync } from 'node:fs';
import { board, cardItem, gh, publishRoadmap, setField, setStatus, STATUSES, TRACKS } from './lib/board.mjs';

const CLOSING = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)/gi;
const PARTIAL = /\b(?:part of|refs?|relates to|towards)\s*:?\s+#(\d+)/gi;
const MENTION = /#(\d+)/g;
const PROMOTION_HEADS = new Set(['dev', 'stage']);
/** The daily schedule that also repairs drift; the others only republish the roadmap. */
const RECONCILE_SCHEDULE = '17 5 * * *';

const numbers = (text, re) => [...new Set([...(text ?? '').matchAll(re)].map((m) => Number(m[1])))];
const log = (msg) => console.log(msg);

/** Moves a card unless that would undo Done or skip past a later status. */
function move(number, status, { from } = {}) {
  const card = cardItem(number);
  if (!card) return;
  if (card.status === 'Done' && status !== 'Done') return;
  if (from && card.status && !from.includes(card.status)) return;
  if (card.status !== status) {
    setField(card.itemId, 'status', status);
    log(`#${number}: ${card.status ?? '—'} → ${status}`);
  }
  if (status === 'In Progress' && card.labels.includes('proposed')) {
    gh('issue', 'edit', String(number), '--repo', board.repo, '--remove-label', 'proposed');
    log(`#${number}: proposed accepted (work started)`);
  }
}

/** Summary, Track and type from either the board CLI body or the issue form. */
function details(body) {
  const section = (name) => body.match(new RegExp(`### ${name}\\s*\\n+([^\\n]+)`))?.[1]?.trim();
  const inline = (name) => body.match(new RegExp(`\\*\\*${name}:\\*\\*\\s*(.+)`))?.[1]?.trim();
  const summary = inline('Summary') ?? section('Summary');
  const trackText = inline('Track') ?? section('Track');
  const track = TRACKS.find((t) => trackText?.startsWith(t));
  const type = section('Type');
  return { summary: summary && summary !== '_No response_' ? summary : undefined, track, type };
}

function fillDetails(number) {
  const card = cardItem(number);
  if (!card) return;
  const { summary, track, type } = details(card.body);
  if (!card.status) setField(card.itemId, 'status', card.state === 'CLOSED' ? 'Done' : 'Not Started');
  if (summary && summary !== card.summary) setField(card.itemId, 'summary', summary);
  if (track && !card.track) setField(card.itemId, 'track', track);
  if (type && !card.labels.includes(`type:${type}`))
    gh('issue', 'edit', String(number), '--repo', board.repo, '--add-label', `type:${type}`);
  log(`#${number}: details synced`);
}

function onIssue(event) {
  const { action, issue } = event;
  if (issue.pull_request) return;
  if (action === 'opened' || action === 'edited') return fillDetails(issue.number);
  if (action === 'reopened') return setStatus(issue.number, 'In Progress');
  if (action === 'closed') {
    const card = cardItem(issue.number);
    if (!card) return;
    if (issue.state_reason === 'not_planned') {
      gh('project', 'item-archive', String(board.projectNumber), '--owner', board.owner, '--id', card.itemId);
      return log(`#${issue.number}: not planned → archived`);
    }
    return move(issue.number, 'Done');
  }
}

function onPullRequest(event) {
  const { action, pull_request: pr } = event;
  const text = `${pr.title}\n${pr.body ?? ''}`;
  const closing = numbers(text, CLOSING);
  const partial = numbers(text, PARTIAL).filter((n) => !closing.includes(n));
  const all = [...closing, ...partial];
  const promotion = PROMOTION_HEADS.has(pr.head.ref);

  if (action === 'closed' && pr.merged) {
    for (const n of closing) {
      move(n, 'Done');
      // GitHub closes "Closes #n" issues only for merges into the default branch.
      if (pr.base.ref !== event.repository.default_branch) {
        gh(
          'issue',
          'close',
          String(n),
          '--repo',
          board.repo,
          '--reason',
          'completed',
          '--comment',
          `Done in #${pr.number} (merged into ${pr.base.ref}).`,
        );
      }
    }
    if (!promotion) for (const n of partial) move(n, 'In Progress');
    return;
  }
  if (action === 'closed') return all.forEach((n) => move(n, 'In Progress'));
  if (promotion) return;
  const target = pr.draft ? 'In Progress' : 'In Review';
  for (const n of all) move(n, target);
}

function onPush(event) {
  const branch = event.ref.replace('refs/heads/', '');
  const fromBranch = branch.match(/^(?:[\w.-]+\/)?(\d+)(?:[-_]|$)/)?.[1];
  const mentioned = (event.commits ?? []).flatMap((c) => numbers(c.message, MENTION));
  const cards = new Set([...(fromBranch ? [Number(fromBranch)] : []), ...mentioned]);
  for (const n of cards) move(n, 'In Progress', { from: ['Not Started', 'Hold', null] });
}

/** Repairs drift: every issue on the board, with details and a status matching its state. */
function reconcile() {
  const issues = JSON.parse(
    gh(
      'issue',
      'list',
      '--repo',
      board.repo,
      '--state',
      'all',
      '--limit',
      '500',
      '--json',
      'number,state,stateReason',
    ),
  );
  for (const i of issues) {
    const card = cardItem(i.number);
    if (!card) continue;
    if (!card.status || !card.summary || !card.track) fillDetails(i.number);
    if (i.state === 'CLOSED' && i.stateReason !== 'NOT_PLANNED' && card.status !== 'Done')
      move(i.number, 'Done');
    if (i.state === 'OPEN' && card.status === 'Done') setStatus(i.number, 'In Progress');
  }
}

const name = process.env.GITHUB_EVENT_NAME;
const event = process.env.GITHUB_EVENT_PATH
  ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
  : {};
if (!STATUSES.length) throw new Error('No statuses in .github/board.json');

if (name === 'issues') onIssue(event);
else if (name === 'pull_request') onPullRequest(event);
else if (name === 'push') onPush(event);

// Event runs stay small (one or two queries per card). The full roadmap and the drift repair read
// every item, so they run on a schedule or on demand only: the GraphQL budget is shared with the
// owner's own tools.
if (name === 'schedule' || name === 'workflow_dispatch') {
  if (name === 'workflow_dispatch' || process.env.SCHEDULE === RECONCILE_SCHEDULE) reconcile();
  publishRoadmap();
  log('roadmap published to the board readme');
}
