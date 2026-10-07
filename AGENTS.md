# Keystone — rules for contributors and coding agents

Keystone is reusable test automation IP: one stable core, versioned capability modules and integration adapters, customized per client without changing the core. Goal and context: `README.md`. Architecture: `docs/architecture.md`. Branching: `docs/branching.md`. Sustainability: `docs/sustainability.md`.

## Session start and work tracking (Keystone IP repo)

- **Start every session** by reading `docs/roadmap.md` (generated bird's-eye view: milestones, cards, statuses, one-line summaries). For live state: `npm run roadmap`, then read it again. Do not browse the board card by card.
- **Every piece of work has a card**, whoever does it, created before or with the work: `npm run board -- card …` (see `scripts/board.mjs`). A card has a one-sentence summary (outcome, not activity), `type:*` and `area:*` labels, a Track, a milestone and a status.
- **Status lives on the board only**: Not Started → In Progress → In Review → Hold → Done. Move it as work moves: `npm run board -- status <n> "<Status>"`.
- **PRs reference their card** (`Closes #n` or `Part of #n`); CI rejects PRs without one (Dependabot excepted).
- **Agent suggestions** are cards with the `proposed` label in the right milestone. The owner accepts by removing the label; never start a proposed card without that.
- **Close the loop**: when work finishes, set the card to Done (merging a `Closes #n` PR into `main` closes it) and run `npm run roadmap` so `docs/roadmap.md` stays current.
- Board: https://github.com/users/asirigunarathna/projects/1 · IDs in `.github/board.json`.

## Authorship

- All work is authored by the repository owner. No tool or assistant attribution anywhere: no `Co-Authored-By` trailers for tools, no "Generated with/by" lines, no tool names or links in commits, PRs, issues, comments, docs, changelogs or generated files.
- Git runs as the configured git user only. Never pass `--author`, override `user.name`/`user.email`, or use `--no-verify`.
- Write code and comments in the surrounding style; no first-person or assistant wording.
- Commit, push or open PRs only when explicitly asked.

## Sustainability (token, compute and storage budget)

Waste is a defect. Apply these by default; deviate only when the task requires it and say why.

- **Read narrowly.** Open the files the task touches, not directories. Search by symbol or path before reading. Never read `node_modules/`, `reports/`, `test-results/`, `package-lock.json`, traces or videos.
- **Results via the summary.** After a run, read `reports/summary.md` (or `summary.json`). Open the HTML report, JUnit XML or a trace only for a failure the summary cannot explain.
- **Run the smallest scope.** One spec or `--grep` first, then `npm run test:changed`, then the full suite only before committing (`npm run verify`). Never re-run a passing suite to "double check".
- **No speculative work.** No unrequested refactors, rewrites, extra files or broad audits. No parallel agents or sub-agents unless the user asks.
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
