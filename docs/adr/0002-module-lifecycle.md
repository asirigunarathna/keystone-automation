# 0002 — Explicit module lifecycle

- Status: accepted
- Date: 2026-10-07

## Context

Capabilities will be added, upgraded and some retired over time (tools change, clients change).

## Decision

Every module self-registers with semver + status (`experimental | stable | deprecated | retired`). `useModule()` warns on deprecated, fails on retired or disabled modules, naming the replacement.

## Consequences

- Retirement is visible and actionable instead of a broken import.
- Clients can disable a capability via config without code changes.
