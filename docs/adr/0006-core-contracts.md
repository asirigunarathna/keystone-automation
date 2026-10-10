# 0006 — Core contracts: results model, adapter API, run lifecycle

- Status: proposed
- Date: 2026-10-07

## Context

ADR 0001 fixes the layers and ADR 0004 (ports and adapters) names the extension points, but the core only defined configuration and the module registry. Without a results model, an adapter API and a run lifecycle, every reporter, CI integration or agent would bind to Playwright directly, and the core could not stay unchanged across engagements.

## Decision

The core owns four contracts, each versioned and exported through `@core` / `@framework`:

1. **Results model** (`src/core/results`) — `RunResult → SuiteResult → CaseResult → StepResult`, plus `Metric` (value, unit, optional budget) and `Artifact` (kind, path, published uri). Defined as zod schemas with `RESULTS_SCHEMA_VERSION`. Non-functional modules emit metrics with `attachMetric(testInfo, metric)`.
2. **Module API** — unchanged surface (`defineModule`, `useModule`); its lifecycle rules move to a shared `LifecycleDescriptor` so modules and adapters follow identical rules.
3. **Adapter API** (`src/core/ports`) — ports `reporter`, `notifier`, `secrets`, `ci`, `artifact-store`, `agent`, `device-cloud` (core 1.15.0, #116), `mailbox` (core 1.18.0, #260). An adapter is `defineAdapter({ name, kind, version, status, description, replacedBy?, create(ctx) })`. Client config turns adapters on by name under `adapters.<name>` with `enabled` and `options`; credentials come from the `secrets` port, which falls back to process env.
4. **Run lifecycle** (`src/core/run`) — `created → running → finished`. `start()` detects CI, attaches agents, notifies reporters; `recordCase()` publishes artifacts and streams cases; `finish()` builds and validates the `RunResult`, then calls reporters, notifiers and detaches agents. Adapter failures never fail a run; they are recorded as `diagnostics`.

The runner is bridged in `src/runner/playwright-reporter.ts`, the only file that knows both Playwright and the adapters. Each Playwright project declares its `module` (and optional `layer`) in project metadata.

## Consequences

- A new CI system, report sink, secrets store or agent is a new adapter; the core does not change.
- Replacing or adding a runner (e.g. k6 for load) means another bridge that feeds the same lifecycle.
- The results model, port interfaces and lifecycle phases are now stable contract: changing one is a major `CORE_API_VERSION` bump with an ADR; adding optional fields or ports is minor. This change is additive, so `CORE_API_VERSION` moves 1.1.0 → 1.2.0.
