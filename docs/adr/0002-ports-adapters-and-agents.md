# 0002 — Ports and adapters for CI, reporting and AI agents

- Status: proposed
- Date: 2026-10-07

## Context

Every engagement brings a different CI system, reporting tooling, secrets store and, increasingly, AI agents. Wiring these into the core would make the core change per client, which breaks the stable-contract goal from ADR 0001.

## Decision

- The core owns typed **ports** (`Reporter`, `Notifier`, `SecretsProvider`, `CiContext`, `ArtifactStore`, `AgentToolset`) and a normalized, versioned **results model**.
- Integrations are **adapters** in `src/adapters/<kind>/<name>` (shared IP) or `clients/<name>/adapters` (client-only). They depend on `@core` only and follow the module lifecycle.
- AI agents reach the framework through an MCP server adapter. The core contains no model, vendor SDK or prompt.

## Consequences

- A new client stack means a new adapter, not a core change.
- The results model becomes part of the stable contract; changing it is a major version.
- Agents can be swapped (or removed) per client with no effect on tests.
