# Keystone — rules for contributors and coding agents

Keystone is reusable test automation IP: one stable core, versioned capability modules and integration adapters, customized per client without changing the core. Goal and context: `README.md`. Architecture: `docs/architecture.md`. Branching: `docs/branching.md`. Sustainability: `docs/sustainability.md`.

## Session start and work tracking (Keystone IP repo)

- **Start every session** with `npm run roadmap`, then read `docs/roadmap.md` (local, git-ignored): milestones, cards, statuses and one-line summaries from the live board. The same roadmap is on the board readme. Do not browse the board card by card.
- **Then read the product set** [`skills/keystone-product/references/`](skills/keystone-product/references/README.md): vision and strategy, capabilities and tool parity (every recognised tool is a peer, ADR 0019 — never treat Keystone as a Playwright framework), portfolio, product journey, SRS, gap analysis and plan. Work follows its plan in order and cites SRS ids; `docs/product/` is generated. A new idea is a `proposed` card, a change of thinking is a brainstorm with the owner that updates the product set first.
- **Knowledge map and skills:** when source locations or reference outputs are unclear, start at [`skills/README.md`](skills/README.md). Reusable workflows live in `skills/<name>/SKILL.md`, sourced QA/QE rules in `rules/`, context-exclusive practices in `best-practices/`, product direction in the product skill references, factual registries in `catalogue/`, and unreviewed evidence/dispositions in `knowledge/`. Do not duplicate normative rule content across these homes.
- **Work policy:** [`docs/work-policy.md`](docs/work-policy.md) is binding — hierarchy workstream → card → tech task, a delivery ticket per workstream, releases under WS-R, Definition of Ready and Done. **Test architecture:** [`docs/test-architecture.md`](docs/test-architecture.md) — portfolio, suites from one set of cases, domain-based client structure, locator and anti-flakiness rules.
- **Every piece of work has a card**, whoever does it, created before or with the work: `npm run board -- card …` (or the Work item issue form). A card has a one-sentence summary (outcome, not activity), `type:*` and `area:*` labels, a Track, a milestone and a status.
- **At the end of every work conversation**, reconcile affected cards with the final agreement: update stale summaries, context, acceptance criteria and links; link replacements and carry forward useful information; create a card for newly agreed work; and keep statuses truthful. Do not mark incomplete work Done. Close superseded work as not planned only when its scope is genuinely abandoned.
- **Status is automatic** (`.github/workflows/board-sync.yml`), for owner, agent, collaborative or parallel work alike:
  - name branches `<kind>/<card>-<slug>` (e.g. `feat/68-board-automation`) or mention `#<card>` in a commit → In Progress
  - open a PR with `Closes #<card>` (or `Part of #<card>`) → In Review; draft → In Progress
  - merge it → Done and closed (`Part of` → back to In Progress); close unmerged → In Progress
  - close an issue → Done; close as not planned → removed from the board; reopen → In Progress
  - Hold is the only manual move: `npm run board -- status <n> Hold`.
- **PRs reference their card**; the `pr-card` check rejects PRs without one (Dependabot excepted).
- **Session handoff card:** keep one "Next session: …" card current — write it in the same step as every summary given to the owner (same content) and after every merged PR (built, in progress, owner decisions, next steps) so an unannounced end loses nothing; finalise it when the owner closes the session; start the next session from it (docs/work-policy.md).
- **End-of-session reconciliation:** before stopping, update every card touched to the final agreed scope and an honest status (docs/work-policy.md).
- **Agent suggestions** are cards with the `proposed` label in the right milestone. The owner accepts by removing the label or by starting the work (which removes it); agents never start a proposed card on their own.
- **Owner decisions:** the board's Decision field (Go, Review, Rework, Hold, Cancel) is set by the owner only; scripts refuse to write it, except **Pending**, which asks for the owner's sign-off (`npm run board -- pending` marks every card in review). A one-word owner comment on a proposed card ("Go!") counts the same. Read them at session start with `npm run board -- decisions` and act: Go → remove `proposed` and plan the work; Review → review and report on the card; Rework → address the owner's comments; Hold → `status <n> Hold`; Cancel → close as not planned.
- Board: https://github.com/users/asirigunarathna/projects/1 · IDs in `.github/board.json`.

## Authorship

- All work is authored by the repository owner. No tool or assistant attribution anywhere: no `Co-Authored-By` trailers for tools, no "Generated with/by" lines, no tool names or links in commits, PRs, issues, comments, docs, changelogs or generated files.
- Git runs as the configured git user only. Never pass `--author`, override `user.name`/`user.email`, or use `--no-verify`.
- Write code and comments in the surrounding style; no first-person or assistant wording.
- Commit, push or open PRs only when explicitly asked.

## Deterministic by default (ADR 0011)

- Scaffolding and generation are scripts; selection, classification and gates are rules. Never call a model from core, modules, generators, CI or gates.
- AI exists only as an adapter a client explicitly enables: read-only by default, budgeted, logged, personal data redacted, and everything it produces is a proposal a person approves through the normal gates.
- Build every capability deterministically first; an AI variant is a separate, optional adapter card.

## Sustainability (token, compute and storage budget)

Waste is a defect. Apply these by default; deviate only when the task requires it and say why.

- **Read narrowly.** Open the files the task touches, not directories. Search by symbol or path before reading. Never read `node_modules/`, `reports/`, `test-results/`, `package-lock.json`, traces or videos.
- **Results via the summary.** After a run, read `reports/summary.md` (or `summary.json`). Open the HTML report, JUnit XML or a trace only for a failure the summary cannot explain.
- **Run the smallest scope.** One spec or `--grep` first, then `npm run test:changed`, then the full suite only before committing (`npm run verify`). Never re-run a passing suite to "double check".
- **No speculative work.** No unrequested refactors, rewrites, extra files or broad audits. No parallel agents or sub-agents unless the user asks.
- **API budget.** GitHub's GraphQL quota is shared with the owner. Poll CI over REST (`gh api repos/<repo>/commits/<sha>/check-runs`) at 30 s or slower; never loop `gh pr checks`; batch board writes; prefer local runs (docs/execution.md) over cloud runs.
- **Short output.** Answer with the result, not a narration of steps. Do not echo file contents back.
- **Generated artifacts stay small.** No committed reports, snapshots without review, or large fixtures; prefer factories over recorded data.

## Architecture

- Read `docs/architecture.md` before structural changes. Layer boundaries are enforced by ESLint.
- `src/core` is the stable contract: backward compatible only; breaking changes need an ADR in `docs/adr/` and a major `CORE_API_VERSION` bump.
- Core never contains client names, URLs, data or engagement-specific logic.
- Capabilities live in `src/modules/<name>` with semver version and lifecycle status (experimental → stable → deprecated → retired). Never delete a module clients use without going through `deprecated`.
- Integrations (CI, reporters, notifiers, secrets, AI agents) are adapters in `src/adapters/<kind>/<name>`, importing `@core` only. Client-only adapters live in `clients/<name>/adapters`.
- Client work lives in `clients/<name>`, imports only from `@framework`, and selects modules in `clients/<name>/keystone.json`.

## Workflow

- Branch from `dev` (`feat/…`, `fix/…`); PR into `dev` with squash merge. Promotion is `dev → stage → main`, one step at a time, with merge commits; never merge a feature straight into `main`. See `docs/branching.md`.
- Before committing: `npm run verify`.
- One concern per commit; conventional prefix (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`), imperative mood.
- Tag known-flaky tests `@quarantine` with a linked issue; quarantine is excluded from gates and must be fixed or deleted within two weeks.
