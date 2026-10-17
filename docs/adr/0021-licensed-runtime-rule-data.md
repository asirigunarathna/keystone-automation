# 0021 — Rule data in the licensed runtime

- Status: accepted (owner direction, 2026-10-16); readable rule files and the rationale projection superseded by ADR 0022
- Date: 2026-10-16
- Card: #591 · Amends: ADR 0015 (client delivery), ADR 0020 (internal knowledge library)

## Context

The client generator previously copied each applicable rule's title and normative statement into `TEST-STRATEGY.md`, while the runtime build omitted the rule data. The owner chose to keep the full rule text in the licensed runtime and limit generated client strategy to selected rule identifiers, applicability and rationale.

The runtime executes on client machines and remains inspectable; the licence and contract are the protection boundary (ADR 0016), not a claim that packaged data cannot be read.

## Decision

1. Package the versioned `rules/*.json` data in `@keystone/runtime`. The rule source remains canonical in Keystone; the package contains the copy for the runtime's rule engine.
2. Select applicable rules from profile facts and client overrides as before. Client-generated strategy and decision files may disclose selected rule IDs, why each applies (including an owner-provided override reason) and its rationale. They must not disclose rule titles, normative statements or unselected rule records.
3. Keep the generator, test packs, internal skills, knowledge-intake sources and signing keys out of the licensed runtime and client scaffold. Preserve the existing minimal CLI registry data required by shipped commands; this decision adds only the versioned rule data.
4. Verify the packaged runtime loads the bundled rule data without depending on a client-local `rules/` directory; verify generated client artifacts contain only the permitted rule projection.

## Consequences

- Runtime releases now carry a versioned copy of the rule base and remain subject to the runtime licence.
- Client strategies retain auditable applicability and rationale without duplicating the normative rule text.
- The package is inspectable by a client with access to it; the licence and contract remain the protection boundary.

## Alternatives considered

- **Copy full applicable rules into each client scaffold:** rejected because it duplicates normative text in client-owned repositories.
- **Keep rule data only in Keystone's IP repository:** rejected because the licensed runtime must carry the rule data it executes.
