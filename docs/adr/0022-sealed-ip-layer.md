# 0022 — Sealed IP layer in the licensed runtime

- Status: accepted (owner direction, 2026-10-17)
- Date: 2026-10-17
- Card: #591 · Amends: ADR 0020 §6, ADR 0021 · Extends: ADR 0016

## Context

The owner's direction: nothing of Keystone's IP is exposed to a client; the protected library is the layer that encapsulates it. ADR 0021 shipped `rules/*.json` as readable files in the runtime and projected each applicable rule's rationale into the client's `TEST-STRATEGY.md` and `keystone.decisions.json`; the runtime CLI also shipped readable catalogue files (landscape, capabilities, tool health). Minification ran only in the locked build, which activates with 1.0.0.

## Decision

1. **One sealed file.** The runtime build writes the rule base and the catalogue data the runtime and its client tools read (KPIs, landscape, capabilities, tool health) into `ip.sealed`: deflated, then AES-256-GCM with a key derived from the runtime version. No `rules/` directory or catalogue JSON ships.
2. **Read only through the runtime.** `src/core/ip.ts` opens it; `loadRules()` and `loadKpis()` read it when installed and read the source files in the Keystone repository. The client tools read catalogue data through `scripts/lib/catalogue-data.mjs`. Neither the sealing nor the opening function is part of the public API.
3. **Client artefacts carry references, not IP.** Generated strategy and decision files list applicable rule IDs and why each applies, as audit references. Rule titles, statements and rationale stay sealed.
4. **Every build is minified** (names kept for supportable stack traces, no source maps). The licence check stays with the locked build from 1.0.0 (ADR 0016 §8).
5. **Skills, best practices, knowledge, the generator, packs and templates never ship** (ADR 0020 §6 unchanged in that respect).

## Consequences

- Honest limit (ADR 0016): code and data on a client machine can be inspected by a determined reader; sealing and minification raise the cost, and the licence and contract make copying unlawful. Client material says "protected", never "cannot be read".
- A sealed file only opens with the runtime version it was built for; a tampered file fails loudly with `IP_SEALED_INVALID`.
- Existing deliveries keep their rationale column until they are rebuilt on a runtime with this ADR.
- Tests prove the package carries `ip.sealed`, no readable rule or catalogue files, and that an installed runtime loads all rules and KPIs from it.
