# 0005 — Sustainability by default and export-based client delivery

- Status: accepted
- Date: 2026-10-08

## Context

Keystone runs in many client ecosystems, often driven by CI bots and AI agents. Unbounded retries, video capture, full-suite reruns and agents reading raw reports multiply cost across every engagement. Client repositories must also receive only what they need, without the IP history or unselected capabilities.

## Decision

- Core config gains an optional `sustainability` section (backward compatible, `CORE_API_VERSION` 1.1.0) whose defaults are the lean profile. Every run writes a compact `reports/summary.{md,json}` for agents and notifiers.
- Agent rules live in a vendor-neutral `AGENTS.md`; tool-specific files only point to it.
- Branches flow `dev → stage → main` for the IP and `<client>-dev → <client>-stage → <client>-main` per client, cut from an IP release.
- _Superseded by [ADR 0015](0015-client-delivery.md): clients receive a generated framework on the Keystone library, not an export._ Previously: client repositories received an export (`scripts/export-client.mjs`) of core + the modules in `clients/<name>/keystone.json`, never a git merge of IP branches.

## Consequences

- Lean behaviour is the default for every client; opting out is an explicit config change.
- IP upgrades reach clients through `--framework-only` exports; client code in `clients/<name>` is never overwritten.
- `src/index.ts` is composed from the module list, so a module must keep its public API in its own `index.ts`.
