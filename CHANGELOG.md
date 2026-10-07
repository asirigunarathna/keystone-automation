# Changelog

Format: [Keep a Changelog](https://keepachangelog.com), versioning: SemVer.

## [0.2.0] — 2026-10-08

### Added

- Core 1.1.0: optional `sustainability` settings (lean defaults: early stop, 1 CI retry, failure-only trace/screenshot, no video, `@quarantine` exclusion, agent summary limits). Backward compatible.
- Core: `CLIENT` defaults to the only client folder when exactly one exists (exported client repos).
- Adapter `reporters/agent-summary`: compact `reports/summary.{md,json}` for agents, notifiers and CI step summaries.
- Client module selection (`clients/<name>/keystone.json`) and `client:export` for pruned, standalone client deliveries with `keystone.lock.json`.
- `test:changed` script; CI on `dev`/`stage`/`main` and `<client>-*` branches with concurrency cancel, docs-only skip, changed-only PRs, browser cache, failure-only report upload.
- `AGENTS.md` (vendor-neutral contributor and agent rules), commit-msg attribution guard, Dependabot (monthly, grouped), CODEOWNERS, PR template.
- Docs: branching and delivery, sustainability, ADR 0004 (ports and adapters), ADR 0005 (sustainability and client delivery).

## [0.1.0] — 2026-10-07

### Added

- Core: layered config (zod-validated), module registry with lifecycle, logger, `FrameworkError`.
- Module `web` 1.0.0: `BasePage`, `BaseComponent`, `openPage` fixture.
- Module `api` 1.0.0: `ApiClient` with schema contracts, status guards, timings; auth strategies.
- Client template + `new:client` scaffolder; `demo` reference client.
- CI workflow, HTML/JUnit reporting, architecture docs and ADRs.
