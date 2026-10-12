# 0019 — Tool parity and the carved engine

- Status: accepted (owner direction, 2026-10-11)
- Date: 2026-10-11
- Cards: #495, #497, #72, #73 and the M8/M9 parity cards · Amends: ADR 0003 (Playwright), ADR 0012 (k6), ADR 0014 (runner-neutral engine)

## Context

Keystone grew on Playwright and k6. ADR 0014 made the core runner-neutral, but other tools reach it only through results import, with fewer capabilities; ADR 0012 lists JMeter and Gatling as "alternatives when the client already uses them". The product therefore reads as a Playwright framework that tolerates other tools.

The owner's direction: Keystone bridges the gap between the tools on the market and two decades of hands-on QA practice. Every recognised QA/QE tool — open source, free or commercial — is usable through Keystone, and a client never switches tool to get Keystone's value. A Cypress team keeps Cypress and gets what Playwright users get; a team doing performance for the first time on JMeter gets the orchestration NeoLoad users pay for.

## Decision

1. **Tools are peers.** In every QA branch the catalogue lists every recognised tool with its licence and parity level. Playwright (UI, API) and k6 (load) remain Keystone's _recommendation for new work_, never a precondition.
2. **The engine carves the best ideas.** When a tool has a capability that changes outcomes, Keystone re-implements the idea once, in the tool-neutral engine, and offers it to every tool in the branch through the bridge. The tool keeps doing what it does; the engine adds what it lacks.
3. **Parity levels P0–P4** (catalogued, imported, native, engine, generated) measure how far each tool reaches the engine. Target: P3 for every recognised open-source tool; P2 for commercial tools through their CLI and API on the client's own licence. The levels and the carved capabilities are maintained in [docs/product/capabilities.md](../product/capabilities.md#tool-parity-adr-0019).
4. **Commercial tools are driven, never resold or bundled.** Keystone calls their CLI or API with the client's licence; proof uses a free tier or trial only, never a paid plan.
5. **The engine contract is tool-neutral first** (ADR 0014): a capability lands in the engine with a contract, then in each bridge.

Carved capabilities stay deterministic (ADR 0011): healing and correlation are rules with recorded decisions, not model calls.

## Contract and conformance

The contract lives in `src/core/engine/conformance.ts`: a reference scenario every bridge implements in its own tool, checks per level, and `assessConformance`, which computes the level from the bridge's results. `tests/core/conformance.spec.ts` runs the scenario through each bridge (Playwright natively, JUnit through import). Engine services are listed as unchecked until the card that carves each one adds its check, so a level never covers a service nobody tested.

## Consequences

- `catalogue/capabilities.json` becomes the landscape of peers (#497); the guided CLI (#487) and the assessment (#489) read it; the product book renders it.
- ADR 0014's depth table is replaced by the parity levels; ADR 0012's scoring stays as the reason k6 is the recommendation for new load work.
- Releases 0.10.0 (web and performance parity) and 0.11.0 (the other branches) carry the bridges; Acme proves each tool on acme-forge before release.
- Documentation never presents Keystone as a Playwright framework; Playwright is one tool among the peers.
