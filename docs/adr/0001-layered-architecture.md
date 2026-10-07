# 0001 — Layered architecture with a stable core

- Status: accepted
- Date: 2026-10-07

## Context

The framework is reusable IP across clients and projects. Client needs differ; the base must not churn per engagement.

## Decision

Split into **core** (contract), **modules** (capabilities) and **clients** (engagement-specific). Clients import only the public API `@framework`. Boundaries are enforced by ESLint rules, not convention.

## Consequences

- Internals can be refactored without touching client code.
- A capability can be swapped by changing one module.
- Slight indirection cost: new helpers must be exported through `src/index.ts`.
