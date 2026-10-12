# 0003 — Playwright + TypeScript as the execution engine

- Status: accepted
- Amended by: [ADR 0019](0019-tool-parity-carved-engine.md) — tools are peers; this choice is a recommendation for new work
- Date: 2026-10-07

## Decision

Use `@playwright/test` for web and API (one runner, fixtures, tracing, parallelism, reporting) with strict TypeScript and zod for config and API contracts.

## Consequences

- One toolchain for UI and API; fixtures compose via `mergeTests`.
- Non-functional tools that need other runtimes (k6, ZAP) integrate as modules with adapters.
