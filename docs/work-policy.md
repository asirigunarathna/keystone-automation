# Work policy

Everything done on Keystone — by the owner, an agent, together or in parallel — is a card on the [board](https://github.com/users/asirigunarathna/projects/1). Research, decisions, documentation and release steps included. If it is not on a card, it did not happen.

## Hierarchy

```
Workstream (label: epic)            one code area, one PR sequence, explicit dependencies
├── Card                            one outcome; usually one PR
│   └── Tech task (label: tech-task) one technical change inside that PR
└── Delivery ticket (label: delivery) last sub-issue: branches, PR targets and releases for every card
WS-R · Releases
└── Release ticket (label: release)  one per milestone, blocked by every card in its scope
```

| Level           | Answers                                                   | Created when                                |
| --------------- | --------------------------------------------------------- | ------------------------------------------- |
| Workstream      | Which part of the code, in which order, depending on what | A new area of work appears                  |
| Card            | Which outcome, and why it matters                         | Before or with the work                     |
| Tech task       | Which technical change makes the outcome happen           | P0/P1 cards at grooming; P2 cards at pickup |
| Delivery ticket | Which branch, which PR target, which release              | With the workstream                         |
| Release ticket  | What ships together and through which gates               | With the milestone                          |

### Tech task categories

Every technical change inside a card is a tech task, labelled `tech-task` plus its category:

| Category                               | Label                             |
| -------------------------------------- | --------------------------------- |
| Code refactoring                       | `type:refactor`                   |
| Architectural change or upgrade        | `type:architecture`               |
| New module                             | `type:module-new`                 |
| Module update                          | `type:module-update`              |
| Design pattern added or changed        | `type:design-pattern`             |
| File and folder structure              | `type:structure`                  |
| Reporting and evidence                 | `type:reporting`                  |
| Generators (OpenAPI, UI scan, codegen) | `type:generator`                  |
| CI and scheduled jobs                  | `type:job`                        |
| Configuration and tooling              | `type:config`                     |
| Integration adapters                   | `type:adapter`                    |
| Tests of the framework itself          | `type:test`                       |
| Documentation                          | `type:docs`                       |
| Research or choosing between options   | `type:research`, `type:selection` |

## Every card carries

- A one-sentence **summary** of the outcome (board field and first line of the body).
- `type:*` and `area:*` labels; `proposed` when an agent suggests it.
- **Track**: Product, Platform, Delivery or Governance.
- **Milestone** (M1–M6 or Backlog), **Priority** (P0–P2), **Size** (XS–XL).
- A **parent** (workstream for cards, card for tech tasks) and **blocked-by** links for real dependencies.

Create it in one command:

```bash
npm run board -- card --parent 87 --title "…" --summary "…" --type generator --area module \
  --track Product --milestone "M2 · API depth and agents (0.4.0)" --priority P0 --size M --blocked-by 54
# a tech task of card #22:
npm run board -- card --tech --parent 22 --title "…" --summary "…" --type generator --track Product \
  --milestone "M2 · API depth and agents (0.4.0)" --priority P0 --size M
```

## Conversation close-out

At the end of every work conversation, reconcile every affected card with the final agreed outcome before handing off or stopping:

- Update the summary, context, acceptance criteria and links when clarification changes the scope or intent. The card must describe the current agreement, not an earlier interpretation.
- Make the relationship between related cards explicit. If a card is superseded, link its replacement and carry forward any useful findings or requirements.
- Keep status truthful: incomplete work is not Done. Mark completed work Done only when its Definition of Done is met. Close genuinely abandoned or superseded work as not planned; otherwise keep it open with the corrected scope.
- If no card yet represents newly agreed work, create one before ending the conversation.

This applies to owner, agent and collaborative work alike. Do not leave stale, duplicate active cards after scope changes.

## Priority and size

| Priority | Meaning                                                                            |
| -------- | ---------------------------------------------------------------------------------- |
| P0       | Critical path to the winning stop (M2 + first pilot); do next, in dependency order |
| P1       | Completes the winning stop or enables the first engagement                         |
| P2       | Later milestones; groomed when a wave reaches it                                   |

| Size | Effort                                |
| ---- | ------------------------------------- |
| XS   | under an hour                         |
| S    | half a day                            |
| M    | one to two days                       |
| L    | three to five days                    |
| XL   | over a week: split before work starts |

## Definition of Ready

A card can start when it has all the fields above, its blockers are Done, its tech tasks exist, it is not XL, and it is not `proposed`.

## Branching

| Work        | Branch                                                                                        | PR into                                         | Merge                 |
| ----------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------- |
| Card        | `<kind>/<card>-<slug>` from `dev` (`feat`, `fix`, `refactor`, `docs`, `ci`, `chore`, `spike`) | `dev`                                           | squash                |
| Tech task   | commits on the card's branch, `#<task>` in the message; its own branch only if reviewed alone | the card's branch or `dev`                      | squash                |
| Promotion   | —                                                                                             | `dev → stage`, `stage → main`                   | merge commit          |
| Hotfix      | `hotfix/<card>-<slug>` from `main`                                                            | `main`, then back to `stage` and `dev`          | squash                |
| Client work | `<client>/<card>-<slug>` from `<client>-dev`                                                  | `<client>-dev → <client>-stage → <client>-main` | squash / merge commit |

Each workstream's delivery ticket lists the branch name of every card before work starts. `npm run board -- card --parent <workstream>` keeps this automatic: the new card's branch row joins the delivery ticket, which it blocks, and it blocks its milestone's release ticket (tech tasks ship inside their card and are skipped). Details: [branching.md](branching.md).

## Releases

Each milestone is a release ticket under **WS-R · Releases**, blocked by every card in its scope. When unblocked: changelog and version → PR `dev → stage` → stage QA gate (full suite and proving ground) → PR `stage → main` → tag and GitHub release → close the milestone → rehearse the client upgrade (Acme).

## Status

Status moves itself ([board-sync](../.github/workflows/board-sync.yml)): branch or commit naming a card → In Progress; PR with `Closes #n` → In Review; merge → Done; close as not planned → removed. Only **Hold** is set by hand: `npm run board -- status <n> Hold`.

## Session handoff card

Every working session keeps one **handoff card** in the backlog (label it in the title: "Next session: …"), so work resumes cleanly even when a session ends without notice:

- Create it when the session starts substantial work (or reuse the open one), status Not Started, milestone of the current work.
- **Publish it together with every summary given to the owner**: the chat summary and the card carry the same content, written in the same step.
- **Update it after every merged pull request**: what was built (cards and PRs), what is in progress, decisions needed from the owner, and the next steps in order. A session that ends abruptly loses at most one change of context.
- When the owner says "next session", "close" or similar, finalise it: the summary, the decisions to discuss, the first card to pick up.
- The next session starts by reading the handoff card (after `npm run roadmap`), discusses it with the owner, then closes it as Done once its decisions are recorded on their cards.

## End-of-session reconciliation

Before a working session ends (owner, agent or both), reconcile every card it touched with the final agreement (#213):

- summary, context, acceptance criteria and links reflect what was finally agreed, not the first request;
- status is honest: never Done for incomplete work; In Progress or Hold with a note on what remains;
- work replaced by a new card is closed as not planned only when its scope is truly abandoned, with a link to the successor and any useful findings moved there;
- small cards (XS, S) need no separate tech tasks: the card is the task.

## Review

Every pull request gets a **Keystone review** (`.github/workflows/review.yml`, locally `npm run review -- <pr>`): the review rules KR-01 to KR-12 in `scripts/lib/review-rules.mjs` (conventional title, card reference, tests with code, core contract, changelog, no tool attribution, no secrets, no client names in core, anti-flakiness, size, module lifecycle, book versioning), one comment updated on every push, and `capability:*` labels for the Keystone capabilities touched. Errors fail the check; warnings and notes go to the human reviewer. The rules are deterministic (ADR 0011); an AI reviewer (GitHub Copilot code review when enabled on the account, or the supervised adapter #279) may be added as a second reviewer whose comments are proposals.

## Definition of Done

PR merged with `Closes #n`, `npm run verify` green, tech tasks closed, `CHANGELOG.md` updated for IP changes, docs updated where behaviour changed.

## Agents

Agents follow this policy exactly: start from `npm run roadmap`, never start a `proposed` card, create a card for any new work they find instead of widening the current one, and keep their output within the sustainability rules in [AGENTS.md](../AGENTS.md).
