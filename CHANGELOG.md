# Changelog

Format: [Keep a Changelog](https://keepachangelog.com), versioning: SemVer.

## [Unreleased]

### Added

- ADR 0011: deterministic by default; AI only as a supervised, budgeted, logged client opt-in behind adapters; principle added to `AGENTS.md` and the test architecture.

- Module `api` 1.1.0, now the same reference pattern as `web`: module-owned `modules.api` options (`requestBudgetMs`, `captureOnFailure`, `maxCapturedExchanges`, `redactHeaders`), `apiConfig` fixture, an `api.request:<METHOD> <path>` metric per request with its budget, and the last exchanges attached to failed tests with secret headers redacted and bodies bounded; offline self-tests under `tests/modules/api`. Error codes `API_NOT_CONFIGURED` (unchanged), `API_INVALID_OPTIONS`.

- `npm run ks -- run`: one command for any client, environment, trigger or suite on the local, container or cloud target (cloud dispatches CI and polls over REST); shipped in client exports.

- Core 1.4.0: run policy (`RUN_TRIGGERS`, `RUN_TARGETS`, `DEFAULT_RUN_POLICY`, `resolveRunPolicy`, `runPolicy` in client config, error `RUN_TRIGGER_UNKNOWN`): per trigger, which tags run and on which target. `npm run test:trigger -- <trigger> [--container]`; CI and the pre-push gate select cases through it; `test:sanity`, `test:regression`, `test:e2e`.

- Runtime setup checklist and troubleshooting in `docs/execution.md` (OrbStack onboarding, VM sizing, Docker Desktop remnants, amd64 images under Rosetta, memory caps, disk hygiene, Podman alternative).

- Client exports run locally first: runner image, `sut` and `container` scripts, pre-push gate, `compose/sut.example.yaml` and the execution guide ship with every export; the generated README leads with local runs.

- Nightly full CI suite on the default branch.

- Pre-push gate (`.githooks/pre-push`): format, lint, typecheck and affected tests locally before any push; deliberate override with `KEYSTONE_SKIP_PREPUSH="<reason>"`.

- Runner image (`Containerfile`, Chromium headless shell, tagged by lockfile hash) and `npm run test:container [-- --fresh]`: warm runs reuse the image and node_modules volume, `--fresh` rebuilds without cache; joins the systems-under-test network when it is up.

- ADR 0010 and `docs/execution.md`: local-first execution (local, container, cloud targets), OrbStack as the macOS default with any Docker-compatible runtime, warm and cold cache modes, and the binding rule that heavy and repeated runs stay local while GitHub Actions runs only shared gates.
- `compose/proving-ground.yaml` (Petstore 1.0.28, PetClinic REST 4.0.2, Juice Shop v20.2.0, pinned, memory-capped) and `npm run sut:up | sut:status | sut:down` with readiness checks and `--fresh` for cold starts; any Docker-compatible runtime (`CONTAINER_CLI`).
- ADR 0008: systems under test for the proving ground (Petstore v3, PetClinic REST, Juice Shop), chosen from a CI spike with measured start-up, capabilities, reset and footprint.
- Core 1.3.0: tag taxonomy (`SUITE_TAGS`, `TAG_PREFIXES`, `tagProblems`, `assertValidTags`, error `TAG_INVALID`) per ADR 0009; `@framework`'s `test` guards every client case's tags before it runs.
- `format:check` (Prettier) in `npm run verify` and CI: unformatted files fail the build.
- Technology catalogue in `docs/test-architecture.md`: default tool and alternatives per test type and level, with selection criteria recorded per engagement.
- `docs/work-policy.md`: workstream → card → tech task hierarchy, delivery tickets, release tickets, Definition of Ready and Done.
- `docs/test-architecture.md`: test portfolio, suites from one set of cases, traceability, domain-based client structure, reliable UI automation practices.
- Board CLI: `--parent`, `--priority`, `--size`, `--blocked-by`, `--tech`; priority and size field IDs in `.github/board.json`.
- Board automation (`board-sync` workflow, `scripts/board-sync.mjs`): issue, branch, commit and PR events move card status and fill Summary, Track and type; daily drift repair; live roadmap on the board readme.
- Work tracking: `scripts/board.mjs` (`npm run board -- card|status`, `npm run roadmap`), generated `docs/roadmap.md`, `.github/board.json`, work-item issue template, `pr-card` check requiring PRs to reference a card.
- `AGENTS.md`: session-start and work-tracking rules (card per work item, status on the board, proposed cards).

### Fixed

- Framework self-tests run under every run-policy trigger; the tag filter applies to client cases only.

### Changed

- `sut` scripts read the compose file from `SUT_COMPOSE`, `compose/sut.yaml` or `compose/proving-ground.yaml`, and readiness probes from its `x-keystone-probes`.
- CI runs only the shared gates: cheap checks on PRs, full suites on `stage`, `main` and client `*-stage`/`*-main`, and nightly; pushes to `dev` no longer run CI; the export check runs on PRs only when `src`, `scripts`, `tests/core` or packages change.
- Board-sync event runs touch only the cards they name; the roadmap readme is rebuilt every six hours and on demand, drift repair daily (GraphQL quota is shared with the owner).
- `docs/roadmap.md` is generated locally (git-ignored) instead of committed; the shared view is the board readme.
- Board code split into `scripts/lib/board.mjs` (shared), `scripts/board.mjs` (CLI) and `scripts/board-sync.mjs` (Actions).
- Client exports ship only the `ci` workflow and drop the board scripts.

## [0.3.0] — 2026-10-08

### Added

- Core 1.2.0: results model (run, suite, case, step, metrics, artifacts) with `RESULTS_SCHEMA_VERSION` 1.0.0 and `attachMetric`.
- Core 1.2.0: adapter API — ports `reporter`, `notifier`, `secrets`, `ci`, `artifact-store`, `agent`; `defineAdapter`, `useAdapter`, `resolveAdapters`, `resolveSecrets`; `adapters` section in client config.
- Core 1.2.0: run lifecycle (`createRun`, `openRun`) with adapter failure isolation as diagnostics.
- Playwright bridge reporter feeding the run lifecycle; project metadata names the module per project.
- Adapters `json-results` (reporter) and `github-actions` (ci), both experimental.
- ADR 0006 (core contracts).
- Module `web` 1.1.0, the reference module pattern: `modules.web` options owned by the module (`pageReadyBudgetMs`, `captureDomOnFailure`), `webConfig` fixture, `web.page-ready` metric from `openPage`, DOM captured as a `dom` artifact on failure, `webProjects()` contributing per-browser projects. New error codes `WEB_NOT_CONFIGURED`, `WEB_INVALID_OPTIONS`.
- Core 1.2.0: module compatibility. Descriptors may declare `coreApi` (semver range of `CORE_API_VERSION`); registration fails with `MODULE_INCOMPATIBLE` outside it. Clients can pin a module range with `modules.<name>.version`; `useModule` fails with `MODULE_VERSION_MISMATCH` outside it.
- Modules declare `coreApi`: `web` `^1.2.0` (uses `attachMetric`), `api` `^1.0.0`.
- ADR 0007 (module compatibility and version pinning).

### Changed

- Module lifecycle rules extracted to a shared `LifecycleDescriptor`; module API unchanged.
- `playwright.config.ts` takes web projects from the web module; the runner bridge maps `dom` attachments to the `dom` artifact kind.

### Fixed

- Core self-tests no longer assume the IP repo layout, so client exports pass their own `verify`; the registry test loads module folders itself instead of relying on test order.
- CI exports a web-only client and runs its typecheck and self-tests.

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
