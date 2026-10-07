# Changelog

Format: [Keep a Changelog](https://keepachangelog.com), versioning: SemVer.

## [Unreleased]

### Added

- Core 1.1.0: results model (run, suite, case, step, metrics, artifacts) with `RESULTS_SCHEMA_VERSION` 1.0.0 and `attachMetric`.
- Core 1.1.0: adapter API — ports `reporter`, `notifier`, `secrets`, `ci`, `artifact-store`, `agent`; `defineAdapter`, `useAdapter`, `resolveAdapters`, `resolveSecrets`; `adapters` section in client config.
- Core 1.1.0: run lifecycle (`createRun`, `openRun`) with adapter failure isolation as diagnostics.
- Playwright bridge reporter feeding the run lifecycle; project metadata names the module per project.
- Adapters `json-results` (reporter) and `github-actions` (ci), both experimental.
- ADR 0004 (core contracts).

### Changed

- Module lifecycle rules extracted to a shared `LifecycleDescriptor`; module API unchanged.

## [0.1.0] — 2026-10-07

### Added

- Core: layered config (zod-validated), module registry with lifecycle, logger, `FrameworkError`.
- Module `web` 1.0.0: `BasePage`, `BaseComponent`, `openPage` fixture.
- Module `api` 1.0.0: `ApiClient` with schema contracts, status guards, timings; auth strategies.
- Client template + `new:client` scaffolder; `demo` reference client.
- CI workflow, HTML/JUnit reporting, architecture docs and ADRs.
