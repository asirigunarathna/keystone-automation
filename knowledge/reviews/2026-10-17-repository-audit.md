# Repository and board audit — 2026-10-17

Machine-checked over every tracked file (713) and every open card (107), so the result is complete rather than sampled. Dispositions are below the findings.

## Files by home (713 tracked)

- src (library): 155
- tests: 114
- scripts (engine/CLI): 83
- clients (proving ground, demo): 78
- docs: 66
- docs/product (generated): 54
- root config: 35
- templates (generator): 26
- knowledge (intake): 19
- packs (generator): 18
- rules: 16
- CI: 14
- skills: 13
- product (canonical): 10
- catalogue: 9
- best-practices: 3

## Broken relative links (3)

- skills/README.md → ../docs/matrices/keystone-matrices-v1.1.0.pdf
- skills/keystone-product/references/vision-strategy.md → diagrams/battleground.svg
- skills/keystone-product/references/vision-strategy.md → diagrams/market.svg

## Statements that contradict current decisions (11)

- README.md:101 — client branches (retired #365, ADR 0015): Branches flow `dev → stage → main`; clients get `<client>-dev → <client>-stage → <client>-main`. See [docs/rul
- docs/architecture.md:175 — client branches (retired #365, ADR 0015): 1. Cut `<client>-main`, `<client>-stage`, `<client>-dev` from an IP release ([branching.md](branching.md)).
- docs/architecture.md:178 — client branches (retired #365, ADR 0015): 4. Promote `<client>-dev → <client>-stage → <client>-main`.
- docs/product/README.md:39 — rationale in client strategy (ADR 0022): | 1.7.2 | 2026-10-16 | Licensed runtime carries versioned rule data; generated client strategies expose only
- docs/product/capabilities.md:17 — rationale in client strategy (ADR 0022): The licensed runtime carries the versioned QA/QE rule data and the catalogue data its tools read, sealed (ADR
- docs/rules.md:5 — rationale in client strategy (ADR 0022): Each rule states when it applies (profile facts) and how Keystone enforces it. The licensed runtime carries th
- docs/work-policy.md:102 — client branches (retired #365, ADR 0015): | Client work | `<client>/<card>-<slug>` from `<client>-dev`
- scripts/rules-doc.mjs:74 — rationale in client strategy (ADR 0022): 'Each rule states when it applies (profile facts) and how Keystone enforces it. The licensed runtime carries t
- skills/keystone-product/references/README.md:39 — rationale in client strategy (ADR 0022): | 1.7.2 | 2026-10-16 | Licensed runtime carries versioned rule data; generated client strategies expose only
- skills/keystone-product/references/capabilities.md:17 — rationale in client strategy (ADR 0022): The licensed runtime carries the versioned QA/QE rule data and the catalogue data its tools read, sealed (ADR
- tests/core/governance.spec.ts:19 — hosted-only runner (KEYSTONE_RUNNER switch, #595): `name: x\non:\n  push:\n${extra}jobs:\n  a:\n    runs-on: ubuntu-latest\n`;

## Scripts no test names (18 of 83)

- scripts/board-sync.mjs
- scripts/brochure.mjs
- scripts/catalogue-doc.mjs
- scripts/deploy-record.mjs
- scripts/env-config.mjs
- scripts/kpis-doc.mjs
- scripts/lib/catalogue-data.mjs
- scripts/lib/compose-index.mjs
- scripts/lib/matrices-data.mjs
- scripts/locator-report.mjs
- scripts/matrices.mjs
- scripts/new-client.mjs
- scripts/pii-check.mjs
- scripts/product-book.mjs
- scripts/product-docs.mjs
- scripts/rules-doc.mjs
- scripts/setup-hooks.mjs
- scripts/test-trigger.mjs

## package.json scripts pointing at missing files (0)

## Library units no test mentions (2 of 54)

- src/adapters/test-management/azure-test-plans
- src/adapters/trackers/azure-boards

## Rules without a source (56 of 141)

- AIG-001, AIG-002, AIG-003, AIG-004, AIG-005, AUT-001, AUT-002, AUT-003, AUT-004, AUT-005, AUT-006, AUT-007, AUT-008, DAT-002, DAT-003, DAT-004, DAT-005, DEF-002, DEF-003, DEF-005, DEL-003, DEL-004, DEL-005, DES-003, DES-004, EXE-002, EXE-003, EXE-004, EXE-005, FUN-001, FUN-003, FUN-005, LAY-002, LAY-003, NFR-004, REP-001, REP-002, REP-003, REP-005, REQ-002, REQ-004, REQ-005, SEC-001, SEC-002, SEC-003, SEC-004, SEC-005, SUS-001, SUS-002, SUS-003, SUS-004, SUS-005, TQA-001, TQA-002, TQA-003, TQA-005

## Open cards (107: 73 work items, 34 workstreams, delivery tickets, handoff)

- Not to the Definition of Ready (summary, context, done-when): 1 — #138
- Not in the plan (neither Phase 1 blocks, release tables nor Phase 2): 5 — #608 #607 #602 #600 #594
- No milestone: 0 —
- Cards the plan names that are no longer open (done or closed): 31

## SRS (101 requirements)

- Built 35 · Partial 29 · Missing 37
- Built or Partial without evidence: 0

## Dispositions

- Broken links (3): fixed; the matrices link now points at the index that names the current version, so a new publish cannot break it.
- Client-branch statements (README, architecture, work policy): rewritten to ADR 0015 (each client's framework in its own repository on the published library). The product-book history row and the changelog stay as history; the governance test's `ubuntu-latest` is a fixture.
- Rationale wording in `scripts/rules-doc.mjs`: aligned with ADR 0022. The capabilities sentence that says no rationale reaches a client is a false positive of the check.
- Cards outside the plan (#594, #600, #602, #607, #608): placed in Phase 1 blocks A, G and I.
- #138: a release ticket with its own template; scope set to Phase 1.
- Shipped tools and adapters without tests: #610.
- Rules without a source: #611.
- SRS: no Built or Partial claim without evidence.

## Correction (same day)

The library-unit check matched folder names only: the Azure Boards and Azure Test Plans adapters are
tested under their display names (`tests/adapters/trackers.spec.ts`, `tests/adapters/test-management.spec.ts`).
#610 is scoped to the shipped scripts with no direct test (deploy-record, env-config, locator-report,
pii-check, test-trigger, new-client, board-sync, compose-index, catalogue-data); for each, the card
first checks whether its library is already tested before adding a test.
