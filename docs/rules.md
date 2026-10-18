# QA/QE rule base

Generated from `rules/*.json` by `npm run rules:doc`; edit the JSON, not this file. 152 rules in 16 areas — must 93, should 57, may 2.

Each rule states when it applies (profile facts) and how Keystone enforces it. The licensed runtime carries the rule data sealed (ADR 0022); each client strategy lists only applicable rule IDs and why each applies.

**Automated:** 126 of 152 rules are enforced by lint, gate, check or scaffold; 26 still rely on doc or review only (listed under [Automation backlog](#automation-backlog)).

## STR · Strategy and governance

### STR-001 — Risk drives scope (must)

Test scope, depth and order follow assessed business and technical risk, recorded per domain in the client profile.

- **Why:** Effort is finite; risk-based selection puts it where failure costs most.
- **Applies:** always
- **Enforced by:** scaffold — framework generator: risk per domain → matrix (#295); review — engagement assessment (#76)
- **Measured by:** [risk-coverage](kpis.md#risk-coverage)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — risk and testing; Advanced Software Testing Vol. 2, Test Manager (Black) — risk-based testing; ISO/IEC/IEEE 29119-2

### STR-002 — Written strategy per engagement (must)

Every client framework ships a test strategy that traces each test type, level, tool and gate to a rule or a stated need.

- **Why:** Choices without reasons drift and cannot be defended to stakeholders.
- **Applies:** always
- **Enforced by:** scaffold — TEST-STRATEGY.md generated (#295)
- **Sources:** ISO/IEC/IEEE 29119-3; Advanced Software Testing Vol. 2, Test Manager (Black) — test strategies and plans; IEEE 730

### STR-003 — Quality goals are measurable (must)

Each engagement defines measurable quality goals (escaped defects, gate pass rate, budgets) before automation scales.

- **Why:** What is not measured cannot be improved or reported honestly.
- **Applies:** always
- **Enforced by:** doc — TEST-STRATEGY.md quality goals; check — release gate (#276)
- **Sources:** ISO/IEC 25010

### STR-004 — Definition of Ready and Done for test work (must)

Test work starts only when ready (scope, data, environment, oracle) and is done only when merged, green and traced.

- **Why:** Unready work wastes runs; undone work hides risk.
- **Applies:** always
- **Enforced by:** doc — docs/work-policy.md; gate — pr-card check
- **Measured by:** [requirements-volatility](kpis.md#requirements-volatility)
- **Sources:** Agile Manifesto; Scrum Guide

### STR-005 — Shift left and right (should)

Testing starts at requirements and continues in production through read-only monitors where the risk warrants it.

- **Why:** Defects are cheapest early; some only appear in production.
- **Applies:** any of frequent-releases, performance-critical
- **Enforced by:** doc — test-architecture; scaffold — monitor trigger (#286)
- **Measured by:** [slo-attainment](kpis.md#slo-attainment), [mean-time-to-detect](kpis.md#mean-time-to-detect), [synthetic-vs-real-outage-gap](kpis.md#synthetic-vs-real-outage-gap), [error-budget-burn-rate](kpis.md#error-budget-burn-rate)
- **Sources:** DORA; Shift-left testing; Continuous Delivery (Humble, Farley)

### STR-006 — Testing principles frame every plan (must)

Plans assume the seven testing principles: testing shows the presence of defects, not their absence; exhaustive testing is impossible; test early; defects cluster; repeated tests lose their power; testing depends on context; a defect-free system can still fail its users.

- **Why:** The principles explain why scope is risk-based, why suites are refreshed and why acceptance needs users; plans that ignore them overpromise.
- **Applies:** always
- **Enforced by:** doc — TEST-STRATEGY.md approach; review — strategy review
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — testing principles

### STR-007 — Product risks are scored, owned and re-assessed (must)

Each product risk has a likelihood and an impact score, an owner and a mitigation (test level, technique and depth); the register is re-assessed every release and whenever defects cluster.

- **Why:** A scored, living register turns "risk drives scope" into a priority order and a test depth per area.
- **Applies:** always
- **Enforced by:** scaffold — risk matrix in TEST-STRATEGY.md (#295); review — release readiness review; check — profile plan check, ks init --strict (#381); check — test design check: @risk traced to cases (#383)
- **Measured by:** [defect-density](kpis.md#defect-density)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — risk and testing; Advanced Software Testing Vol. 1, Test Analyst (Black) — risk-based testing; Advanced Software Testing Vol. 2, Test Manager (Black) — risk-based testing

### STR-008 — Entry and exit criteria per level (must)

Each test level and release states measurable entry criteria (build, environment and data ready) and exit criteria (risk and requirement coverage, open defects by severity, pass rate); starting and stopping are decided against them.

- **Why:** Without criteria, when to start and stop testing is negotiated under deadline pressure instead of decided.
- **Applies:** always
- **Enforced by:** doc — TEST-STRATEGY.md quality goals; gate — release quality gate (#276); check — profile plan check, ks init --strict (#381)
- **Measured by:** [open-defects-by-severity](kpis.md#open-defects-by-severity), [test-execution-progress](kpis.md#test-execution-progress), [defect-find-fix-trend](kpis.md#defect-find-fix-trend)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test planning and estimation; Advanced Software Testing Vol. 2, Test Manager (Black) — test planning; ISO/IEC/IEEE 29119-2

### STR-009 — The strategy blends named approaches (should)

The strategy names its mix of approaches (analytical by risk or requirements, model-based, methodical with checklists, process-compliant, reactive and exploratory, consultative, regression-averse) and why each fits the context.

- **Why:** No single approach suits a whole system; naming the mix makes the trade-offs reviewable.
- **Applies:** always
- **Enforced by:** doc — TEST-STRATEGY.md approach; check — profile plan check, ks init --strict (#381)
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test strategies

### STR-010 — Test independence matches risk (should)

Independence scales with risk and integrity level: in agile teams through pairing, peer review and tester-designed acceptance tests; a separate test team for high risk; independent verification and validation (IEEE 1012) where the integrity level or a regulator requires it.

- **Why:** Authors share their own blind spots; independence finds different defects but costs coordination, so it is applied where it pays.
- **Applies:** always
- **Enforced by:** review — case review and PR review
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — independence of testing; Software Testing Foundations (Spillner, Linz, Schaefer) — test organisation; Advanced Software Testing Vol. 2, Test Manager (Black) — test team organisation; IEEE 1012

### STR-011 — The test process improves from measurement (should)

The test process is assessed periodically, against a reference model (TMMi, TPI NEXT, CMMI) or analytically from KPIs and retrospectives, and each improvement is planned, piloted and verified.

- **Why:** Improvement driven by evidence sticks; ad hoc change repeats old problems.
- **Applies:** always
- **Enforced by:** review — engagement assessment (#76); doc — docs/work-policy.md
- **Measured by:** [defect-rework-velocity](kpis.md#defect-rework-velocity)
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test process improvement; CMMI; DORA, Accelerate State of DevOps

### STR-012 — A QA plan covers product and process assurance (must)

Each engagement has a QA plan stating product assurance (what is verified and validated, against which criteria) and process assurance (how conformance to the agreed process is checked), with nonconformances tracked to closure.

- **Why:** Testing the product without checking the process lets the same defects return; a plan makes both auditable.
- **Applies:** always
- **Enforced by:** scaffold — TEST-STRATEGY.md (#295); check — rule audit report (#392); check — profile plan check, ks init --strict (#381)
- **Sources:** IEEE 730; ISO/IEC/IEEE 29119-2; CMMI — process and product quality assurance

### STR-013 — Conformance is audited from evidence (must)

Every applicable must rule shows evidence for each release: the output of its automated enforcement, or a recorded review for rules still enforced by people. Missing evidence is a nonconformance with an owner and a due date.

- **Why:** Conformance that is asserted rather than evidenced does not survive an audit or a regulator.
- **Applies:** always
- **Enforced by:** check — rule audit report (#392); gate — release quality gate (#276)
- **Sources:** IEEE 730; CMMI — process and product quality assurance; ISO 19011

### STR-014 — Integrity level sets verification rigour (must)

The system integrity level (IEEE 1012) or safety class (IEC 62304 class A–C, ISO 26262 ASIL A–D, DO-178C level A–E) is recorded per component and sets the required activities, structural coverage, independence and documentation.

- **Why:** Rigour proportional to consequence is what safety standards certify; under- or over-testing both fail.
- **Applies:** any of safety-critical, medical-device
- **Enforced by:** review — strategy review; check — profile plan check, ks init --strict (#381)
- **Sources:** IEEE 1012; IEC 62304; ISO 26262; DO-178C

### STR-015 — QA maps onto the lifecycle in use (should)

Verification, validation, configuration management and quality assurance responsibilities are mapped onto the client's lifecycle (plan-driven, Scrum, SAFe or continuous delivery), so every process step has its quality activity and owner.

- **Why:** The same QA practice applies in every lifecycle; only where and by whom it happens changes.
- **Applies:** always
- **Enforced by:** doc — TEST-STRATEGY.md lifecycle; check — profile plan check, ks init --strict (#381)
- **Sources:** ISO/IEC/IEEE 12207; ISO/IEC/IEEE 29119-2

### STR-016 — Quality is owned by the whole team (must)

Testers work inside delivery teams; developers own unit and integration tests; a story is done only when its tests are automated, traced to it and passing in the pipeline; quality specialists own the strategy, risk analysis and test design, and coach the team.

- **Why:** Quality added after development is slow and expensive; embedded, shared ownership is what makes continuous testing work.
- **Applies:** always
- **Enforced by:** check — traceability matrix (#104); gate — pr-card check and pre-push gate
- **Measured by:** [requirement-coverage](kpis.md#requirement-coverage)
- **Sources:** Agile Manifesto; Scrum Guide; SAFe — built-in quality

### STR-017 — Every quality target ends with a verdict (should)

Each measurable quality target is listed with its source, expected value, actual value, evidence and owning stage, and ends Met, Not Met or Unverified; Unverified counts as not met, and a target is deferred only to a later stage that is scheduled to verify it.

- **Why:** A target nobody verified passes silently; making Unverified a failure keeps quality goals honest.
- **Applies:** always
- **Enforced by:** gate — release gate (npm run gate, #276); doc — keystone-qe Build and Test gate record (#622)
- **Measured by:** [requirement-coverage](kpis.md#requirement-coverage)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — Build and Test target verification matrix; ISO/IEC/IEEE 29119-2 — test monitoring and control

### STR-018 — Lifecycle phase boundaries are verified from traceability (should)

Before work moves from requirements to design, from design to build, and from build to operation, the trace from requirements through design, code and tests is checked for gaps and contradictions, and the verdict is recorded.

- **Why:** Gaps found at a phase boundary cost less than gaps found in production.
- **Applies:** always
- **Enforced by:** check — keystone-qe traceability and testability sensors (#622)
- **Measured by:** [phase-containment](kpis.md#phase-containment)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — phase boundary verification; IEEE 1012 — verification and validation per lifecycle activity

## REQ · Requirements and testability

### REQ-001 — Acceptance criteria are testable (must)

Every requirement in scope has acceptance criteria with an observable outcome and an oracle.

- **Why:** Untestable requirements produce untestable software and arguments.
- **Applies:** always
- **Enforced by:** review — testability review (#283)
- **Measured by:** [requirement-ac-met-rate](kpis.md#requirement-ac-met-rate)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — fundamental test process

### REQ-002 — Requirements carry ids (must)

Requirements in scope have stable ids that tests reference with @req tags.

- **Why:** Traceability needs a key on both ends.
- **Applies:** always
- **Enforced by:** lint — tag taxonomy @req (ADR 0009)
- **Sources:** ISO/IEC/IEEE 29148 — requirements are uniquely identified

### REQ-003 — Testability of the system is assessed (should)

Observability, controllability, stable test ids and environment access are scored at engagement start.

- **Why:** Low testability caps automation value; fixing it early is cheaper than working around it.
- **Applies:** always
- **Enforced by:** review — assessment testability score (#76)
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — maintainability

### REQ-004 — Ambiguity is raised, not guessed (should)

Ambiguous or conflicting requirements are raised to the owner before tests encode an interpretation.

- **Why:** Tests that guess turn ambiguity into false confidence.
- **Applies:** always
- **Enforced by:** review — scenario review
- **Measured by:** [requirements-ambiguity-ratio](kpis.md#requirements-ambiguity-ratio)
- **Sources:** ISO/IEC/IEEE 29148 — requirements are unambiguous

### REQ-005 — Requirement coverage is visible (must)

Each run reports which requirements passed, failed or were not tested.

- **Why:** Stakeholders decide on requirements, not on test counts.
- **Applies:** always
- **Enforced by:** check — traceability matrix (#104)
- **Measured by:** [requirement-coverage](kpis.md#requirement-coverage)
- **Sources:** ISO/IEC/IEEE 29119-3 — traceability of test documentation

### REQ-006 — The test basis is reviewed before it is built (must)

Stories, acceptance criteria, designs and interface specifications are reviewed before implementation (in refinement with business, development and testing for agile teams) using checklists; formality rises with risk, up to inspection for safety- or regulation-critical items.

- **Why:** Defects found in the test basis are the cheapest to fix and prevent whole classes of failures.
- **Applies:** always
- **Enforced by:** review — testability review (#283); doc — TEST-STRATEGY.md approach
- **Measured by:** [phase-containment](kpis.md#phase-containment), [review-effectiveness](kpis.md#review-effectiveness), [three-amigos-signoff-rate](kpis.md#three-amigos-signoff-rate)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — reviews; Advanced Software Testing Vol. 1, Test Analyst (Black) — reviews; Advanced Software Testing Vol. 2, Test Manager (Black) — reviews; ISO/IEC 20246

### REQ-007 — Test conditions precede test cases (should)

Test analysis lists prioritised test conditions per requirement and risk before cases are designed (in agile teams, acceptance criteria and examples are the conditions); their level of detail follows the risk and the stability of the test basis.

- **Why:** Conditions are the reviewable "what to test"; cases written without them drift into the "how" and hide gaps.
- **Applies:** always
- **Enforced by:** doc — test design guide (#288); review — case review
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — fundamental test process; Advanced Software Testing Vol. 1, Test Analyst (Black) — test analysis

### REQ-008 — Examples specify behaviour (should)

Acceptance criteria are written as concrete examples agreed by business, development and testing before build, and the examples become automated acceptance tests (Given/When/Then only where the business reads them).

- **Why:** Examples remove ambiguity earlier than any review and turn the specification into a regression suite.
- **Applies:** always
- **Enforced by:** scaffold — test packs per journey (#360); lint — tag taxonomy @req (ADR 0009)
- **Measured by:** [bdd-compliance-index](kpis.md#bdd-compliance-index)
- **Sources:** Specification by Example (Adzic); Agile Manifesto

### REQ-009 — Traceability finds orphans in both directions (should)

Every requirement and acceptance criterion is reached by a test, and every test, design element or piece of code traces back to a requirement; anything that traces to nothing is reported as an orphan with its owner.

- **Why:** Untested requirements and unrequired tests are both waste or risk.
- **Applies:** always
- **Enforced by:** check — requirement ledger (npx keystone requirements, #535); review — case review
- **Measured by:** [requirement-coverage](kpis.md#requirement-coverage)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — element-level traceability, reverse coverage and orphans; ISO/IEC/IEEE 29148 — bidirectional traceability

## DES · Test design

### DES-001 — Use explicit design techniques (must)

Cases are derived with named techniques (equivalence classes, boundary values, decision tables, state transitions, pairwise) recorded in the case.

- **Why:** Technique-based design finds more defects with fewer cases and is reviewable.
- **Applies:** always
- **Enforced by:** doc — test design guide (#288); review — case review; check — test design check, npm run design (#383)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test design techniques; Advanced Software Testing Vol. 1, Test Analyst (Black) — test techniques; ISO/IEC/IEEE 29119-4

### DES-002 — Negative and boundary paths are covered (must)

Every input-bearing operation has negative and boundary cases, not only the happy path.

- **Why:** Most defects live at edges and in error handling.
- **Applies:** any of api, ui
- **Enforced by:** scaffold — negative/boundary generation (#280)
- **Measured by:** [main-vs-alternative-paths](kpis.md#main-vs-alternative-paths)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — black-box techniques

### DES-003 — One case, many suites (must)

A case is written once and tagged into every suite it belongs to; suites are never copies.

- **Why:** Copies diverge; one source keeps maintenance linear.
- **Applies:** always
- **Enforced by:** lint — tag guard (ADR 0009)
- **Sources:** Keystone ADR 0009 — tags, suites and layers

### DES-004 — Business journeys are end-to-end (should)

Critical business journeys are covered end to end across UI, API and data.

- **Why:** Integration defects hide between layers that each pass alone.
- **Applies:** always
- **Enforced by:** scaffold — @e2e journeys per domain (#295)
- **Sources:** ISO/IEC/IEEE 29119-4 — scenario testing

### DES-005 — Exploratory sessions complement scripts (may)

Time-boxed exploratory sessions with charters run on new or risky features and are recorded.

- **Why:** Scripts confirm the known; exploration finds the unknown.
- **Applies:** always
- **Enforced by:** doc — exploratory sessions (#288)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — experience-based techniques; Advanced Software Testing Vol. 1, Test Analyst (Black) — experience-based techniques

### DES-006 — Expected results come from an independent oracle (must)

Every check takes its expected result from a source independent of the implementation: a specification or contract (OpenAPI, schemas), a model or reference implementation, invariants and metamorphic relations, an approved baseline, or production signals (SLOs). Output captured from the system is never accepted without review, and an AI judge is only a supervised adapter whose verdicts a person approves.

- **Why:** A test that compares the system with itself can detect change but not wrongness.
- **Applies:** always
- **Enforced by:** lint — test-quality guard (#275); review — case and snapshot review
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — fundamental test process; Advanced Software Testing Vol. 1, Test Analyst (Black) — test oracles

### DES-007 — Each technique states its coverage criterion (must)

Each design technique names its coverage target (every valid and invalid partition, two- or three-value boundaries, every decision-table rule, all states and valid and invalid transitions, every use-case flow), and the target rises with risk.

- **Why:** A technique without a coverage target cannot be reviewed or shown to be complete.
- **Applies:** always
- **Enforced by:** doc — test design guide (#288); review — case review
- **Measured by:** [defects-per-test-case](kpis.md#defects-per-test-case)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — black-box techniques; Advanced Software Testing Vol. 1, Test Analyst (Black) — specification-based techniques; ISO/IEC/IEEE 29119-4

### DES-008 — Combinations are sampled, not enumerated (must)

Parameter, configuration and environment combinations are selected with pairwise or classification-tree techniques, value spaces are explored with property-based generation, and combinations known to be risky are added explicitly.

- **Why:** Exhaustive testing is impossible, and most interaction defects involve two factors.
- **Applies:** always
- **Enforced by:** doc — test design guide (#288); review — case review
- **Measured by:** [permutation-data-coverage](kpis.md#permutation-data-coverage)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — testing principles; Advanced Software Testing Vol. 1, Test Analyst (Black) — combinatorial techniques

### DES-009 — Defect taxonomies guide experience-based tests (should)

Error guessing and checklist-based testing draw on a written defect taxonomy and the system's own defect history, which are kept current from triage.

- **Why:** Experience-based testing is strongest when the experience is written down and shared.
- **Applies:** always
- **Enforced by:** doc — test design guide (#288); check — failure knowledge base (#278)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — experience-based techniques; Advanced Software Testing Vol. 1, Test Analyst (Black) — defect-based and experience-based techniques

### DES-010 — Techniques are combined by risk (should)

High-risk areas get at least one specification-based and one experience-based technique, plus structural coverage where the code is in scope; low-risk areas may rely on one technique.

- **Why:** Each family of techniques finds different defects; combining them is how depth follows risk.
- **Applies:** always
- **Enforced by:** review — case review; check — test design check, npm run design (#383)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — choosing techniques; Advanced Software Testing Vol. 1, Test Analyst (Black) — choosing techniques

## LAY · Test levels and layers

### LAY-001 — Test at the lowest effective level (must)

Each behaviour is tested at the cheapest level that can detect its failure; UI tests cover journeys, not logic.

- **Why:** Lower levels are faster, more stable and cheaper to maintain.
- **Applies:** always
- **Enforced by:** doc — test-architecture portfolio; review — case review
- **Sources:** Test pyramid (Cohn); Software Testing Foundations (Spillner, Linz, Schaefer) — test levels

### LAY-002 — API layers L0–L4 (must)

APIs are tested in layers: L0 stability, L1 coverage, L2 contract (generated), L3 module rules, L4 business journeys (written).

- **Why:** Generated layers absorb change; written layers carry intent.
- **Applies:** any of api
- **Enforced by:** lint — @layer tags (ADR 0009); scaffold — api-layers (#22)
- **Sources:** Keystone ADR 0009 — tags, suites and layers

### LAY-003 — Contracts come from the spec (must)

When an OpenAPI spec exists, L0–L2 are generated from it at run time and never hand-written.

- **Why:** Hand-written contract tests drift from the spec and repeat work.
- **Applies:** all of openapi
- **Enforced by:** scaffold — api-layers generator (#22)
- **Sources:** OpenAPI Specification 3.1; Keystone api-layers (docs/api-layers.md, #22)

### LAY-004 — Contract-first between services (should)

Services exchange contracts verified on both sides (spec-driven or consumer-driven).

- **Why:** Integration breaks are caught before deployment, not after.
- **Applies:** any of microservices
- **Enforced by:** scaffold — contract testing (#113)
- **Measured by:** [api-contract-breakage-rate](kpis.md#api-contract-breakage-rate)
- **Sources:** Pact

### LAY-005 — Events are tested as contracts (should)

Published events have schemas and are asserted by consumers in tests.

- **Why:** Event-driven systems fail silently when payloads drift.
- **Applies:** any of events
- **Enforced by:** scaffold — messaging module (#48)
- **Sources:** AsyncAPI

### LAY-006 — Structural coverage scales with criticality (should)

Where code is in scope, component tests measure statement and decision coverage against risk-based thresholds; condition, MC/DC or multiple-condition coverage is used where a standard (DO-178C, ISO 26262, IEC 61508) or criticality requires it. Coverage finds gaps; it is not a quality goal on its own.

- **Why:** Coverage shows what was not exercised; the criterion must match what a failure would cost.
- **Applies:** always
- **Enforced by:** doc — test-architecture portfolio; review — case review
- **Measured by:** [changed-code-coverage](kpis.md#changed-code-coverage), [code-coverage](kpis.md#code-coverage)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — white-box techniques; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — structure-based testing; DO-178C; ISO 26262-6

### LAY-007 — Integration is incremental and contract-first (should)

Integration follows a stated order (by business flow, top-down, bottom-up or by availability); service boundaries are checked with consumer-driven contracts and virtualised dependencies in the pipeline, on ephemeral environments where possible; big-bang integration is avoided.

- **Why:** Incremental integration localises interface defects; big-bang integration hides them.
- **Applies:** any of api, microservices, events
- **Enforced by:** scaffold — contract testing (#113), network control (#112)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test levels

### LAY-008 — Acceptance involves the people who carry the risk (must)

User, operational (backup, restore, recovery, monitoring, progressive rollout), contractual and regulatory acceptance are planned with the business and operations owners, who make the acceptance decision; for continuous delivery, acceptance includes verifying the change in production behind flags or canaries.

- **Why:** A system without known defects can still fail to meet its users’ needs; only the people carrying the risk can accept it.
- **Applies:** always
- **Enforced by:** doc — TEST-STRATEGY.md levels; review — release readiness review; check — profile plan check, ks init --strict (#381)
- **Measured by:** [customer-reported-defects](kpis.md#customer-reported-defects)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — testing principles; Software Testing Foundations (Spillner, Linz, Schaefer) — test levels; IEEE 1012

### LAY-009 — Fast checks gate every commit (must)

Every commit runs static analysis, unit, component and contract tests in a commit stage that gives a verdict in minutes; slower suites run at merge, stage and release gates under the run policy.

- **Why:** Shift-left only works when the earliest feedback is fast enough that people wait for it.
- **Applies:** always
- **Enforced by:** gate — run policy (#80) and pre-push gate; check — run trends: feedback time (#61)
- **Measured by:** [feedback-time](kpis.md#feedback-time), [pr-test-cycle-efficiency](kpis.md#pr-test-cycle-efficiency)
- **Sources:** Continuous Delivery (Humble, Farley); DORA, Accelerate State of DevOps; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — static analysis

### LAY-010 — Structural coverage meets the standard (must)

Safety-related code reaches the structural coverage its standard demands for its level (for example MC/DC for DO-178C level A, decision coverage for level B, statement coverage for level C; the ISO 26262-6 and IEC 62304 expectations per ASIL or class), with uncovered code justified.

- **Why:** Certification depends on demonstrated coverage, not on test counts.
- **Applies:** any of safety-critical, medical-device
- **Enforced by:** check — changed-code coverage KPI (#391); review — certification review
- **Measured by:** [changed-code-coverage](kpis.md#changed-code-coverage)
- **Sources:** DO-178C; ISO 26262-6; IEC 62304; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — structure-based testing

## FUN · Functional testing

### FUN-001 — Smoke proves deployability (must)

A small @smoke suite proves each environment is usable after every deploy, in minutes.

- **Why:** Fast signal stops wasted downstream runs on broken environments.
- **Applies:** always
- **Enforced by:** lint — @smoke tag; gate — run policy pr/main (#80)
- **Measured by:** [canary-rollback-rate](kpis.md#canary-rollback-rate)
- **Sources:** ISTQB Glossary — smoke test

### FUN-002 — Regression is selective and complete at gates (must)

Regression runs fully at the QA gate and selectively (affected cases) earlier.

- **Why:** Full runs everywhere waste time; selective runs everywhere miss risk.
- **Applies:** always
- **Enforced by:** gate — run policy stage/pre-stage (#80)
- **Measured by:** [pass-rate](kpis.md#pass-rate)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test types; Continuous Delivery (Humble, Farley)

### FUN-003 — Assertions check outcomes, not steps (must)

Tests assert business outcomes and observable state, not only that actions completed.

- **Why:** Step-only tests pass while the product is wrong.
- **Applies:** always
- **Enforced by:** lint — test-quality guard (#275); review — case review
- **Sources:** xUnit Test Patterns (Meszaros) — State Verification

### FUN-004 — Roles and permissions are tested (should)

Each user role's allowed and forbidden actions are tested on critical domains.

- **Why:** Authorization defects are common and costly.
- **Applies:** any of ui, api
- **Enforced by:** scaffold — auth sessions per role (#42)
- **Sources:** OWASP ASVS V4

### FUN-005 — Mobile behaviour is tested on real constraints (should)

Mobile journeys run on representative devices or emulators, including network and permission states.

- **Why:** Desktop success says little about mobile reality.
- **Applies:** any of mobile
- **Enforced by:** scaffold — mobile module (#27)
- **Measured by:** [crash-free-sessions](kpis.md#crash-free-sessions)
- **Sources:** Keystone ADR 0013 — mobile stack

### FUN-006 — Fixed defects are confirmed and guarded (must)

Every fix is confirmation-tested with the original reproduction, and an automated regression test for it is added at the lowest effective level.

- **Why:** Confirmation proves the fix; the regression test stops the defect from returning.
- **Applies:** always
- **Enforced by:** check — known-failures registry (#256); review — PR review
- **Measured by:** [defect-reopen-rate](kpis.md#defect-reopen-rate)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test types

### FUN-007 — Regression scope comes from impact analysis (must)

Every change (feature, fix, migration, configuration, platform upgrade or retirement) is analysed for impact, and regression scope is selected from that analysis and the risk register.

- **Why:** Maintenance changes break areas nobody touched; impact analysis decides how much to retest.
- **Applies:** always
- **Enforced by:** check — changed-test selection (test:changed); gate — run policy (#80)
- **Measured by:** [change-failure-rate](kpis.md#change-failure-rate), [test-impact-savings](kpis.md#test-impact-savings)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — maintenance testing

### FUN-008 — Suites are refreshed against the pesticide paradox (should)

Each release reviews the regression suite: obsolete and redundant cases are retired, cases are added for escaped defects and new risks, and data and paths are varied.

- **Why:** Repeating the same tests stops finding new defects, and an unpruned suite grows slower without growing stronger.
- **Applies:** always
- **Enforced by:** review — release retrospective; check — run trends (#61)
- **Measured by:** [escaped-defects](kpis.md#escaped-defects)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — testing principles

### FUN-009 — Interoperability is verified on both sides (should)

Data exchanged with other systems is checked for accuracy and completeness where it is received as well as where it is sent (formats, encodings, rounding, time zones).

- **Why:** Defects hide in the translation between systems, which neither side tests alone.
- **Applies:** any of api, microservices, events
- **Enforced by:** scaffold — contract testing (#113), messaging module (#48)
- **Sources:** Advanced Software Testing Vol. 1, Test Analyst (Black) — functional quality characteristics

### FUN-010 — Changes to existing systems start from a test baseline (should)

Before changing an existing system, the existing suites run and their totals, failures and coverage are recorded; after the change the same suites run again, and every new failure is a regression to fix before the change proceeds.

- **Why:** Without a baseline, a regression cannot be told from a failure that was already there.
- **Applies:** always
- **Enforced by:** check — run history and failure classification (#277); review — case review
- **Measured by:** [change-failure-rate](kpis.md#change-failure-rate)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — brownfield safeguards, test baseline protocol; Working Effectively with Legacy Code (Feathers) — characterization tests

## NFR · Non-functional testing

### NFR-001 — Performance budgets are explicit (must)

Response time and page-render budgets are defined per critical journey and measured on every QA-gate run.

- **Why:** Without budgets, regressions in speed go unnoticed until users complain.
- **Applies:** any of performance-critical, ui
- **Enforced by:** check — metrics with budgets (web/api modules); scaffold — perf module (#24)
- **Measured by:** [perf-budget-compliance](kpis.md#perf-budget-compliance)
- **Sources:** Google Web Vitals; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — performance efficiency

### NFR-002 — Accessibility is checked on every journey (must)

Automated accessibility checks run as a lens on UI journeys; critical issues fail the gate.

- **Why:** Accessibility is a legal and moral requirement; automated checks catch the common half.
- **Applies:** any of accessibility-required, ui
- **Enforced by:** scaffold — a11y lens (#28)
- **Measured by:** [a11y-violations](kpis.md#a11y-violations)
- **Sources:** WCAG 2.2 AA; Advanced Software Testing Vol. 1, Test Analyst (Black) — accessibility

### NFR-003 — Security baseline per release (must)

Each release candidate gets a dynamic security baseline and authorization tests on its API.

- **Why:** Common vulnerabilities are cheap to detect and expensive to ship.
- **Applies:** any of api, ui
- **Enforced by:** scaffold — security module (#45), BOLA/injection (#282)
- **Measured by:** [security-findings](kpis.md#security-findings), [dast-runtime-findings](kpis.md#dast-runtime-findings)
- **Sources:** OWASP Top 10; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — security

### NFR-004 — Non-functional checks are lenses, not suites (should)

Render, accessibility, responsive and visual checks run over existing journeys instead of separate suites.

- **Why:** One journey, many results: no duplicated tests.
- **Applies:** always
- **Enforced by:** doc — run once, test many ways (#74)
- **Sources:** Keystone lenses (#74)

### NFR-005 — Resilience is verified (should)

Critical journeys are checked under injected latency, errors and outages of dependencies.

- **Why:** Systems fail; graceful degradation must be proven.
- **Applies:** any of microservices, performance-critical
- **Enforced by:** scaffold — resilience testing (#115)
- **Measured by:** [chaos-resilience-pass-rate](kpis.md#chaos-resilience-pass-rate), [mean-time-between-failures](kpis.md#mean-time-between-failures)
- **Sources:** Release It! (Nygard); Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — reliability

### NFR-006 — Compliance checks for regulated data (must)

Journeys handling regulated or personal data are checked for exposure, consent and audit trails.

- **Why:** Regulatory failures carry fines and trust loss.
- **Applies:** any of regulated, personal-data, health-data, payments
- **Enforced by:** scaffold — compliance checks (#287)
- **Measured by:** [nfr-privacy-regulatory-score](kpis.md#nfr-privacy-regulatory-score)
- **Sources:** GDPR; HIPAA Security Rule; PCI DSS v4.0; GDPR Art. 25 and 32

### NFR-007 — Every quality characteristic is decided (must)

Each ISO/IEC 25010:2023 characteristic (functional suitability, performance efficiency, compatibility, interaction capability, reliability, security, maintainability, flexibility, safety) is recorded as in scope with tests and targets, or out of scope with a reason.

- **Why:** An untested characteristic should be a decision, not an omission.
- **Applies:** always
- **Enforced by:** scaffold — TEST-STRATEGY.md (#295); review — strategy review; check — profile plan check, ks init --strict (#381)
- **Sources:** ISO/IEC 25010; Advanced Software Testing Vol. 1, Test Analyst (Black) — quality characteristics; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — quality characteristics; ISO/IEC 25010:2023

### NFR-008 — Load models follow operational profiles (must)

Load, stress, scalability and endurance tests use workloads derived from production usage (transaction mix, volumes, peaks and growth), and each test type has its own pass criteria.

- **Why:** Unrealistic load proves nothing about behaviour in production.
- **Applies:** any of performance-critical
- **Enforced by:** scaffold — perf module (#24)
- **Measured by:** [perf-budget-compliance](kpis.md#perf-budget-compliance), [saturation-threshold](kpis.md#saturation-threshold)
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — performance efficiency

### NFR-009 — Recovery is rehearsed (should)

Backup and restore, failover and disaster recovery are tested against recovery time and recovery point objectives, with fault injection where the architecture allows it.

- **Why:** Recoverability is only known once it has been exercised.
- **Applies:** any of regulated, microservices, performance-critical
- **Enforced by:** scaffold — resilience testing (#115)
- **Measured by:** [failed-deployment-recovery-time](kpis.md#failed-deployment-recovery-time), [mean-time-to-isolate](kpis.md#mean-time-to-isolate), [observability-coverage](kpis.md#observability-coverage)
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — reliability

### NFR-010 — Supported platforms are declared and sampled (should)

Supported browsers, devices, operating systems and versions are declared, and the test matrix samples them by usage share and risk; installation and upgrade paths are tested where software is installed.

- **Why:** Compatibility and portability defects only appear on the platforms actually tested.
- **Applies:** any of ui, mobile
- **Enforced by:** doc — TEST-STRATEGY.md platforms; check — runner projects per platform; check — profile plan check, ks init --strict (#381)
- **Measured by:** [platform-coverage](kpis.md#platform-coverage)
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — portability

### NFR-011 — Usability is evaluated with heuristics and users (should)

Key journeys get a heuristic or checklist-based usability review, and high-impact journeys are tried by representative users; findings are logged as defects.

- **Why:** Automation checks behaviour, not whether people can use it.
- **Applies:** any of ui, mobile
- **Enforced by:** review — usability review
- **Sources:** Advanced Software Testing Vol. 1, Test Analyst (Black) — usability

### NFR-012 — Latency is judged by percentiles, each load test answers one question (must)

Response times are judged by percentiles (p95 as the main objective, p99 for the tail), never by averages; each load test is chosen for its question: ramp-up for the breaking point, steady state for sustained capacity, spike for elasticity, soak for leaks.

- **Why:** An average hides the slow requests users feel; a test without a question gives numbers without a decision.
- **Applies:** any of performance-critical
- **Enforced by:** check — perf budgets on p95 and p99 (perf module, #498)
- **Measured by:** [perf-budget-compliance](kpis.md#perf-budget-compliance)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — NFR validation methods; Site Reliability Engineering (Beyer et al.) — service level objectives

### NFR-013 — Performance is compared with a baseline (should)

Each performance run is compared with the last accepted baseline for the same profile; a degradation beyond the agreed tolerance (10 % unless stated) fails the run even when the absolute budget still holds.

- **Why:** Budgets catch the cliff; baselines catch the slope.
- **Applies:** any of performance-critical
- **Enforced by:** doc — performance strategy in TEST-STRATEGY.md
- **Measured by:** [perf-budget-compliance](kpis.md#perf-budget-compliance), [benchmark-latency-stability](kpis.md#benchmark-latency-stability)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — quality gate 2, performance baseline; Continuous Delivery (Humble, Farley) — capacity testing

## DAT · Test data and environments

### DAT-001 — No real personal data (must)

No real person's data appears in tests, fixtures, code or reports.

- **Why:** Privacy law and client trust; leaks are irreversible.
- **Applies:** always
- **Enforced by:** doc — test data policy (#264); check — PII pattern check (#264)
- **Sources:** GDPR Art. 5; HIPAA Privacy Rule

### DAT-002 — Tests create their own data (must)

Each test creates and cleans up the data it needs through factories; seeded data is read, never relied on to be mutable.

- **Why:** Shared mutable data makes tests order-dependent and flaky.
- **Applies:** always
- **Enforced by:** scaffold — data factories (#43)
- **Measured by:** [test-data-readiness](kpis.md#test-data-readiness)
- **Sources:** xUnit Test Patterns (Meszaros) — Fresh Fixture

### DAT-003 — Environments are declared, not assumed (must)

Every environment's URLs, settings and known characteristics are declared in config and validated before runs.

- **Why:** Hidden environment assumptions cause unexplained failures.
- **Applies:** always
- **Enforced by:** check — config schema validation; doc — environment knowledge files (#257)
- **Sources:** Continuous Delivery (Humble, Farley) — managing environments

### DAT-004 — Dependencies are controlled (should)

Third-party and unstable dependencies are mocked, replayed or containerized in automated runs.

- **Why:** Results must depend only on the system under test.
- **Applies:** always
- **Enforced by:** scaffold — network control (#112), compose SUTs (#218)
- **Sources:** xUnit Test Patterns (Meszaros) — Test Double

### DAT-005 — Environments are reproducible (should)

Systems under test for automation can start from pinned images and reset to a known state.

- **Why:** Reproducible environments make failures reproducible.
- **Applies:** any of multi-environment, microservices
- **Enforced by:** scaffold — compose with pinned images (ADR 0008)
- **Measured by:** [environment-drift](kpis.md#environment-drift)
- **Sources:** Continuous Delivery (Humble, Farley) — managing environments; Keystone ADR 0008 — systems under test

### DAT-006 — No live cardholder data outside production (must)

Primary account numbers and sensitive authentication data are never used in development or test; test card numbers come from the payment provider or are generated and marked as test data.

- **Why:** Live card data in test environments brings them into PCI DSS scope and is a breach waiting to happen.
- **Applies:** any of payments
- **Enforced by:** check — PII pattern check, Luhn-valid card numbers (#264)
- **Sources:** PCI DSS v4.0 req. 6.5

### DAT-007 — Test data is shaped by the real contract (should)

Fixtures, factories and stubs are typed by, or checked against, the product's own types, schemas or API specifications, so they break when the real shape changes; data for an error-path test starts from a valid value and changes only the field under test.

- **Why:** Data the real system never produces gives false passes and false failures.
- **Applies:** always
- **Enforced by:** scaffold — data factories (#43); review — case review
- **Measured by:** [flaky-rate](kpis.md#flaky-rate)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — test data management; xUnit Test Patterns (Meszaros) — Creation Method

## AUT · Automation engineering

### AUT-001 — Layered test architecture (must)

Client code follows tests → flows → ui/api objects → framework, enforced by lint.

- **Why:** Separation keeps change local: one screen, one object; one rule, one flow.
- **Applies:** always
- **Enforced by:** lint — layer rules; scaffold — domain structure (#105); lint — client repos: @keystone/runtime/eslint preset in npm run verify (#406)
- **Measured by:** [test-maintenance-ratio](kpis.md#test-maintenance-ratio)
- **Sources:** Keystone ADR 0001 — layered architecture

### AUT-002 — User-facing locators first (must)

Locators use role, label or agreed test ids before text or CSS; XPath and positional selectors are not allowed.

- **Why:** Stable locators are the main cure for UI test fragility.
- **Applies:** any of ui
- **Enforced by:** lint — locator rule (#108); lint — client repos: @keystone/runtime/eslint preset in npm run verify (#406)
- **Sources:** Keystone locator strategy (docs/locator-strategy.md, #108); WAI-ARIA 1.2 — roles and accessible names

### AUT-003 — Locators live in one place (must)

Each screen's locators are defined once in its ui object; tests and flows never contain selectors.

- **Why:** Duplicated selectors multiply rework on every UI change.
- **Applies:** any of ui
- **Enforced by:** lint — no raw selectors outside ui objects (#108); lint — client repos: @keystone/runtime/eslint preset in npm run verify (#406)
- **Sources:** Keystone locator strategy (docs/locator-strategy.md, #108)

### AUT-004 — Wait on state, never on time (must)

Tests wait for application state with auto-waiting and web-first assertions; fixed sleeps are forbidden.

- **Why:** Time-based waits are both slow and flaky.
- **Applies:** any of ui
- **Enforced by:** lint — ban waitForTimeout (#109); lint — client repos: @keystone/runtime/eslint preset in npm run verify (#406)
- **Sources:** xUnit Test Patterns (Meszaros) — Erratic Test

### AUT-005 — Tests are independent (must)

Each test runs in isolation (fresh context, own data) and passes in any order and in parallel.

- **Why:** Order-dependent tests fail unpredictably and block parallelism.
- **Applies:** always
- **Enforced by:** check — fullyParallel run; scaffold — isolation defaults (#109)
- **Sources:** xUnit Test Patterns (Meszaros) — Independent Test

### AUT-006 — Generate what can be derived (must)

Code derivable from a spec, definition or template is generated by scripts; generated files are never edited by hand.

- **Why:** Generation removes repetition and keeps code in sync with its source.
- **Applies:** always
- **Enforced by:** scaffold — generators (#22, #255, #258); review — generated-file headers
- **Sources:** Keystone ADR 0011 — scaffolding and generation are scripts

### AUT-007 — Configuration is data (must)

Environments, suites, budgets and options are configuration validated by schema, never constants in tests.

- **Why:** One place to change, validated before any run.
- **Applies:** always
- **Enforced by:** check — config schema (core)
- **Sources:** Keystone ADR 0006 — core contracts

### AUT-008 — Reuse through the framework (should)

Cross-client capabilities live in Keystone modules; client folders contain only client knowledge.

- **Why:** Reuse multiplies value across engagements and keeps clients lean.
- **Applies:** always
- **Enforced by:** lint — clients import @framework only
- **Measured by:** [test-component-reuse](kpis.md#test-component-reuse)
- **Sources:** Keystone ADR 0001 — layered architecture

### AUT-009 — Automate by return, not by habit (must)

A case is automated when it is repeated, stable, deterministic to check and worth its maintenance; one-off, volatile or judgement-heavy checks stay manual or exploratory, with the reason recorded. Cheap generation, by people or agents, does not change this: maintenance and run cost do.

- **Why:** Automation pays back only through repetition; automating everything multiplies maintenance.
- **Applies:** always
- **Enforced by:** review — case review; doc — test-architecture portfolio
- **Measured by:** [automation-coverage](kpis.md#automation-coverage)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — tool benefits and risks; Advanced Software Testing Vol. 2, Test Manager (Black) — test tools; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — test automation

### AUT-010 — Tests speak in domain actions and generated data (should)

Tests are written in typed domain actions (screen and API objects, flows, fixtures) with data from factories and generators; table-driven cases are used where many inputs share one flow. Recorded scripts and spreadsheet keyword tables are not kept as testware, and people and agents author through the same actions.

- **Why:** The intent of keyword- and data-driven design, separating what is tested from how, survives; typed code adds refactoring, review and safe agent authoring that tables cannot give.
- **Applies:** always
- **Enforced by:** scaffold — test packs (#360); lint — layer rules
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — keyword-driven and data-driven automation

### AUT-011 — Tools are piloted before rollout (should)

A new tool is selected against written criteria, piloted on a real scope with measured benefit and cost, then rolled out with training and usage guidelines.

- **Why:** Most tool failures come from unrealistic expectations and missing process, not from the tool.
- **Applies:** always
- **Enforced by:** doc — technology catalogue selection criteria (#198)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — introducing a tool; Advanced Software Testing Vol. 2, Test Manager (Black) — test tools

### AUT-012 — Test tools are qualified where the standard requires (must)

Tools whose output is relied on without further checking are assessed for their impact and validated or qualified to the standard (DO-330 tool qualification, ISO 26262-8 tool confidence level, FDA computer software assurance), with the assessment recorded.

- **Why:** An unqualified tool can silently invalidate the evidence a certification depends on.
- **Applies:** any of safety-critical, medical-device
- **Enforced by:** doc — technology catalogue selection criteria (#198); review — certification review
- **Sources:** DO-330; ISO 26262-8; FDA computer software assurance guidance

## TQA · Test code quality

### TQA-001 — No hollow tests (must)

Every test asserts a meaningful outcome; tautologies, empty tests and assertion-free tests fail the gate.

- **Why:** Hollow tests create false confidence, whoever wrote them.
- **Applies:** always
- **Enforced by:** lint — test-quality guard (#275); lint — client repos: @keystone/runtime/eslint preset in npm run verify (#406)
- **Measured by:** [mutation-score](kpis.md#mutation-score)
- **Sources:** Keystone test-quality guard (#275)

### TQA-002 — No focused or skipped tests merge (must)

Focused (.only) and skipped tests without a linked card never reach dev.

- **Why:** Focused tests silently shrink suites; unexplained skips hide defects.
- **Applies:** always
- **Enforced by:** lint — forbidOnly + no-skipped-test (#275); lint — client repos: @keystone/runtime/eslint preset in npm run verify (#406)
- **Sources:** Keystone test-quality guard (#275)

### TQA-003 — Every test is tagged (must)

Every client test carries at least one suite tag from the taxonomy.

- **Why:** Untagged tests fall out of every selection.
- **Applies:** always
- **Enforced by:** lint — tag guard (ADR 0009)
- **Sources:** Keystone ADR 0009 — tags, suites and layers

### TQA-004 — Test code is reviewed like product code (must)

Test changes go through pull requests with format, lint, typecheck and review.

- **Why:** Test code is code; unreviewed tests rot.
- **Applies:** always
- **Enforced by:** gate — pre-push gate, PR checks
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — reviews

### TQA-005 — Names state behaviour (should)

Test titles state the behaviour and expected outcome in domain language.

- **Why:** Readable names make reports actionable for non-authors.
- **Applies:** always
- **Enforced by:** review — case review
- **Sources:** xUnit Test Patterns (Meszaros) — tests as documentation

### TQA-006 — Static analysis runs before tests (must)

Linting, type checking and static analysis (control flow, data-flow anomalies, complexity) run on every change before dynamic tests, and their findings block the merge.

- **Why:** Static analysis finds defects without execution, earlier and cheaper than any test run.
- **Applies:** always
- **Enforced by:** lint — eslint and typecheck in npm run verify; gate — pre-push gate
- **Measured by:** [complexity-ceiling](kpis.md#complexity-ceiling)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — static analysis; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — static analysis

### TQA-007 — Test code stays simple (should)

Test code has no branching logic, low complexity and no duplication; shared steps move into the framework, so a failing test is diagnosable by reading it.

- **Why:** The maintainability of testware decides whether automation survives.
- **Applies:** always
- **Enforced by:** review — case review; lint — layer rules
- **Measured by:** [test-maintenance-ratio](kpis.md#test-maintenance-ratio)
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — maintainability

### TQA-008 — Tests and targets are never weakened to pass (must)

A failing test, threshold, coverage target or baseline is fixed at its cause; it is never skipped, loosened, rewritten to match the behaviour, or excluded from coverage to make a run pass. A coverage exclusion needs a reason and evidence that it took effect.

- **Why:** Weakening the check hides the defect and turns the suite into a rubber stamp.
- **Applies:** always
- **Enforced by:** gate — PR review, test-quality guard (#275); review — threshold and baseline changes
- **Measured by:** [escaped-defects](kpis.md#escaped-defects)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — Build and Test failure predicate; coverage-ignore pragmas; xUnit Test Patterns (Meszaros) — Self-Checking Test

### TQA-009 — A new test is seen to fail before it passes (should)

When tests are written before the code (TDD, BDD, ATDD), each new test is run first and fails for the missing behaviour, not for a broken test; its failing output is kept as evidence before the code makes it pass.

- **Why:** A test never seen failing may be unable to fail.
- **Applies:** always
- **Enforced by:** doc — keystone-qe test-design stage (#622); review — case review
- **Measured by:** [mutation-score](kpis.md#mutation-score)
- **Sources:** Test-Driven Development: By Example (Beck) — red, green, refactor; AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — Code Generation Testing Contract

## EXE · Execution and CI/CD

### EXE-001 — Run policy decides what runs where (must)

Which cases run on each trigger (pre-push, PR, stage, main, nightly) is declared in the run policy, not in workflow files.

- **Why:** Policy as config keeps selection consistent and auditable.
- **Applies:** always
- **Enforced by:** check — run policy (#80)
- **Sources:** Continuous Delivery (Humble, Farley)

### EXE-002 — Local first, cloud for shared gates (must)

Heavy and repeated runs happen locally in containers; CI runs only shared gates.

- **Why:** Cloud minutes and quotas are finite; local runs are free and fast.
- **Applies:** always
- **Enforced by:** doc — ADR 0010; gate — pre-push gate
- **Sources:** Keystone ADR 0010 — local-first execution

### EXE-003 — Fail fast and stop early (must)

Runs stop after a failure budget and run cheap checks before expensive ones.

- **Why:** A broken build should cost seconds, not an hour.
- **Applies:** always
- **Enforced by:** check — maxFailures, pre-push order
- **Measured by:** [feedback-time](kpis.md#feedback-time)
- **Sources:** Continuous Delivery (Humble, Farley) — the commit stage fails fast

### EXE-004 — Flaky tests are quarantined and fixed (must)

Tests passing only on retry are quarantined with a card and fixed or deleted within two weeks.

- **Why:** Flakiness destroys trust in every result.
- **Applies:** always
- **Enforced by:** check — flaky detector (#109); lint — @quarantine tag
- **Measured by:** [flaky-rate](kpis.md#flaky-rate), [quarantine-age](kpis.md#quarantine-age)
- **Sources:** xUnit Test Patterns (Meszaros) — Erratic Test

### EXE-005 — Results are identical across targets (should)

The same selection gives the same results locally, in containers and in CI, from pinned images and versions.

- **Why:** If results depend on the machine, they prove nothing.
- **Applies:** always
- **Enforced by:** check — runner image pinned to lockfile (#219)
- **Sources:** Continuous Delivery (Humble, Farley) — build once, the same environment everywhere

### EXE-006 — Entry criteria are checked before a run (must)

A run starts only after the build, environment health and test data are confirmed by smoke or health checks; otherwise it stops as blocked, not failed.

- **Why:** Running against a broken environment wastes time and floods triage with false failures.
- **Applies:** always
- **Enforced by:** gate — smoke first in the run policy (#80)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test planning and estimation; Advanced Software Testing Vol. 2, Test Manager (Black) — test execution

### EXE-007 — Every result identifies what was tested (must)

Each run records the versions of the test object, the testware, the configuration and the environment, so any result can be reproduced and compared.

- **Why:** Without configuration management, results can be neither trusted nor repeated.
- **Applies:** always
- **Enforced by:** check — results model (core)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — configuration management

## DEF · Defects and triage

### DEF-001 — Every failure carries evidence (must)

A failure includes expected vs actual, the step, the request/response or screenshot and a replay.

- **Why:** Evidence turns minutes of reproduction into seconds of reading.
- **Applies:** always
- **Enforced by:** check — failure evidence (api/web modules, #106)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — incident management

### DEF-002 — Known failures are registered, not ignored (must)

Known defects skip only the cases they break, per environment, linked to a bug, reviewed by a person.

- **Why:** Red must mean new; silent skips hide regressions.
- **Applies:** always
- **Enforced by:** check — known-failures registry (#256)
- **Measured by:** [quarantine-age](kpis.md#quarantine-age)
- **Sources:** Keystone known-failures registry (docs/known-failures.md, #256)

### DEF-003 — Failures are classified (should)

Each failure is labelled product, test, environment, data or flaky by rules before triage.

- **Why:** Correct routing halves triage time.
- **Applies:** always
- **Enforced by:** check — failure classification (#277)
- **Measured by:** [failure-cause-mix](kpis.md#failure-cause-mix), [build-failure-attribution](kpis.md#build-failure-attribution)
- **Sources:** IEEE 1044 — classification for software anomalies

### DEF-004 — Defects are filed reproducibly (should)

Filed defects include steps, environment, data, evidence bundle and requirement.

- **Why:** Unreproducible defects bounce between teams.
- **Applies:** always
- **Enforced by:** scaffold — issue bundles (#29)
- **Measured by:** [defect-rejection-rate](kpis.md#defect-rejection-rate)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — incident management; IEEE 1044

### DEF-005 — Recurring failures reuse known fixes (may)

Recurring failure signatures are matched to curated fixes.

- **Why:** Teams stop solving the same problem twice.
- **Applies:** always
- **Enforced by:** check — failure knowledge base (#278)
- **Measured by:** [defect-recurrence](kpis.md#defect-recurrence)
- **Sources:** Keystone failure knowledge base (#278)

### DEF-006 — Defects follow one lifecycle (must)

Defects move through defined states (new, open, deferred, rejected, fixed, confirmed, closed) with an owner in each state; rejecting or deferring needs a reason. A defect fixed within the story that introduced it may skip the record; every escaped defect is recorded.

- **Why:** A shared lifecycle keeps status honest and measurable across teams.
- **Applies:** always
- **Enforced by:** doc — defect workflow in TEST-STRATEGY.md; scaffold — issue bundles (#29); check — defect record check, npm run defects (#384)
- **Measured by:** [defect-age](kpis.md#defect-age)
- **Sources:** Advanced Software Testing Vol. 1, Test Analyst (Black) — defect management; Advanced Software Testing Vol. 2, Test Manager (Black) — defect management; IEEE 1044; ISO/IEC/IEEE 29119-3

### DEF-007 — Severity and priority are separate (must)

Severity (impact on the system) is set by testing; priority (order of fixing) is set by the business in triage; both are recorded.

- **Why:** Merging them hides either the business urgency or the technical impact.
- **Applies:** always
- **Enforced by:** review — defect triage; check — profile plan check, ks init --strict (#381); check — defect record check, npm run defects (#384)
- **Measured by:** [open-defects-by-severity](kpis.md#open-defects-by-severity)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — incident management; Advanced Software Testing Vol. 2, Test Manager (Black) — defect management

### DEF-008 — Root cause and phase are recorded (should)

Escaped and critical defects get a blameless root-cause review; closed defects record root cause, phase introduced and phase found, and detection percentage and phase containment are reviewed per release.

- **Why:** Root-cause data shows where prevention pays and where testing leaks.
- **Applies:** always
- **Enforced by:** check — failure classification (#277); review — release retrospective; check — defect record check, npm run defects (#384)
- **Measured by:** [escaped-defects](kpis.md#escaped-defects), [defect-detection-percentage](kpis.md#defect-detection-percentage), [phase-containment](kpis.md#phase-containment)
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect management; IEEE 1044

## REP · Reporting and metrics

### REP-001 — One results model (must)

All tools report into one results model; summaries, dashboards and agents read only from it.

- **Why:** One source of truth makes every report consistent.
- **Applies:** always
- **Enforced by:** check — results model (core)
- **Sources:** Keystone ADR 0014 — runner-neutral engine and one results model

### REP-002 — Summaries for decisions, details on demand (must)

Every run produces a short summary; full reports are kept only for failures.

- **Why:** Decision makers need signal, not volume.
- **Applies:** always
- **Enforced by:** check — agent summary, failure-only artifacts
- **Sources:** Keystone sustainability (docs/sustainability.md) — summaries before raw reports

### REP-003 — Trends over snapshots (should)

Flaky rate, duration, budget breaches and pass rate are tracked across runs.

- **Why:** Single runs mislead; trends reveal drift.
- **Applies:** always
- **Enforced by:** check — run trends (#61), local history (#224)
- **Sources:** ISO/IEC/IEEE 29119-2 — test monitoring and control

### REP-004 — Release decisions are evidence-based (must)

Each release gets a go, conditional or no-go verdict with the risks and evidence behind it.

- **Why:** Release decisions should rest on data, not optimism.
- **Applies:** always
- **Enforced by:** gate — release quality gate (#276)
- **Measured by:** [escaped-defects](kpis.md#escaped-defects), [first-time-gate-pass-rate](kpis.md#first-time-gate-pass-rate)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test monitoring and control

### REP-005 — Report in the client's tools (should)

Results reach the client's chat, test management and dashboards through adapters.

- **Why:** Quality information is used where teams already work.
- **Applies:** always
- **Enforced by:** scaffold — notifiers (#30), test management (#117)
- **Sources:** Keystone ADR 0017 — open-source options in every integration category

### REP-006 — Reports show residual risk, not only counts (must)

Status and release reports show which risks are covered, partly covered or open, with tests and defects mapped to them, so stakeholders decide on the residual risk.

- **Why:** Pass counts say nothing about what could still go wrong.
- **Applies:** always
- **Enforced by:** gate — release quality gate (#276); check — traceability matrix (#104); check — KPI calculator, npm run kpis (#391)
- **Measured by:** [risk-coverage](kpis.md#risk-coverage)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test monitoring and control; Advanced Software Testing Vol. 2, Test Manager (Black) — risk-based testing

### REP-007 — Every metric informs a decision (should)

Metrics come from the Keystone KPI catalogue and are chosen per goal (goal-question-metric) across product, process, delivery and cost; each states the decision it informs, its target and its owner.

- **Why:** Metrics without a decision become vanity reporting or invite gaming.
- **Applies:** always
- **Enforced by:** check — KPI catalogue: every KPI measures a rule (#390); check — run trends (#61); check — KPI calculator, npm run kpis (#391)
- **Measured by:** [defect-density](kpis.md#defect-density)
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring and metrics

### REP-008 — Report the cost of quality (should)

Engagement reports express the value of testing as cost of quality: prevention and appraisal costs against internal and external failure costs, including incident, rework and delay costs avoided.

- **Why:** Testing is funded when its value is stated in business terms.
- **Applies:** always
- **Enforced by:** doc — engagement reports
- **Measured by:** [cost-of-quality](kpis.md#cost-of-quality)
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — business value of testing

### REP-009 — Quality is reported with a balanced KPI set (must)

Each engagement tracks KPIs from every family in the Keystone catalogue that applies (product quality, coverage, effectiveness, defect flow, automation health, delivery, operations, cost), each with a target and an owner, and reviews them at every release.

- **Why:** A single metric is gamed or misread; a balanced set shows quality, speed and cost together.
- **Applies:** always
- **Enforced by:** check — KPI catalogue (#390); scaffold — quality goals in TEST-STRATEGY.md (#381); check — profile plan check, ks init --strict (#381); check — KPI calculator, npm run kpis (#391)
- **Measured by:** [defect-detection-percentage](kpis.md#defect-detection-percentage)
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring and metrics; ISO/IEC 25023; DORA, Accelerate State of DevOps

### REP-010 — Delivery is measured with the DORA keys (should)

Deployment frequency, lead time for changes, change failure rate, failed deployment recovery time and rework rate are tracked from CI and incidents; testing aims to lower change failure rate without lengthening lead time.

- **Why:** Speed and stability move together in high performers; testing that only adds time is a cost, not a control.
- **Applies:** any of frequent-releases
- **Enforced by:** check — deployment events and KPI calculator, npm run deploy and npm run kpis (#396)
- **Measured by:** [deployment-frequency](kpis.md#deployment-frequency), [lead-time-for-changes](kpis.md#lead-time-for-changes), [change-failure-rate](kpis.md#change-failure-rate), [failed-deployment-recovery-time](kpis.md#failed-deployment-recovery-time), [deployment-rework-rate](kpis.md#deployment-rework-rate)
- **Sources:** DORA, Accelerate State of DevOps; Continuous Delivery (Humble, Farley)

## DEL · Delivery and engagement

### DEL-001 — Assess before building (must)

Every engagement starts with a scored assessment of the client's systems, risks, tools and team.

- **Why:** Building before understanding produces the wrong framework.
- **Applies:** always
- **Enforced by:** review — assessment (#76)
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test process improvement; CMMI

### DEL-002 — Augment before replacing (must)

Existing client suites are integrated and migrated gradually rather than rewritten.

- **Why:** Rewrites stall delivery and lose knowledge.
- **Applies:** any of legacy-suite
- **Enforced by:** doc — technology catalogue selection criteria; scaffold — results import (#199), migration toolkit (#73)
- **Sources:** Strangler fig (Fowler)

### DEL-003 — Clients receive only what they selected (must)

Deliveries contain the core, the selected modules and the client's own code, never other clients' work or IP history.

- **Why:** Protects the IP and keeps client repos lean.
- **Applies:** always
- **Enforced by:** check — client export (#16)
- **Sources:** Keystone ADR 0015 — client delivery

### DEL-004 — Teams can own it after handover (must)

Every delivery includes onboarding, glossary, contributing guide and local-first runs.

- **Why:** A framework only the vendor can run is a liability.
- **Applies:** always
- **Enforced by:** doc — onboarding playbook (#62); check — handover kit check in npm run verify (#399)
- **Sources:** Keystone ADR 0015 — client delivery; handover kit (#399)

### DEL-005 — Upgrades are routine (should)

Clients receive framework upgrades through framework-only exports without touching their tests.

- **Why:** Frozen frameworks rot; painful upgrades never happen.
- **Applies:** always
- **Enforced by:** check — --framework-only export
- **Sources:** Keystone ADR 0015 — the library is a versioned dependency clients upgrade

### DEL-006 — Estimates are reasoned and calibrated (must)

Test effort is estimated with at least two methods and its assumptions stated: in agile teams as part of the team estimate, forecast from throughput and cycle time; in plan-driven work from a work breakdown and past metrics; estimates are compared with actuals to calibrate the next.

- **Why:** A single-method estimate is a guess; calibration against actuals is what makes estimates trustworthy.
- **Applies:** always
- **Enforced by:** review — engagement assessment (#76); check — profile plan check, ks init --strict (#381)
- **Measured by:** [test-effort-variance](kpis.md#test-effort-variance)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — test planning and estimation; Advanced Software Testing Vol. 2, Test Manager (Black) — estimation

### DEL-007 — Test closure hands over knowledge (must)

At each release and engagement end, testware is archived with its versions, open risks and defects are handed over, and lessons learned are recorded and fed into the next plan.

- **Why:** Closure is where most test knowledge is lost.
- **Applies:** always
- **Enforced by:** doc — onboarding playbook (#62); check — versioned client deliveries (#364)
- **Sources:** Software Testing Foundations (Spillner, Linz, Schaefer) — fundamental test process; Advanced Software Testing Vol. 2, Test Manager (Black) — test closure

### DEL-008 — Distributed testing has one plan (should)

When testing is split across vendors, client teams, release trains or locations, responsibilities, entry and exit criteria, tooling and the defect workflow are agreed in one plan, with an explicit owner for each level (a system team for train-level integration in SAFe).

- **Why:** Gaps and overlaps between teams are where defects escape.
- **Applies:** always
- **Enforced by:** doc — TEST-STRATEGY.md roles
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — distributed, outsourced and insourced testing

### DEL-009 — The delivery model shapes the QA operating model (should)

The QA operating model fits the client's delivery model (embedded testers in Scrum teams, a system team and shared enablers in SAFe release trains, a test centre of excellence for governance across programmes, or a managed service), while the rules stay the same and only the ownership changes.

- **Why:** One rule base across operating models keeps quality comparable while respecting how each client works.
- **Applies:** always
- **Enforced by:** doc — TEST-STRATEGY.md roles; review — engagement assessment (#76); check — profile plan check, ks init --strict (#381)
- **Sources:** Scrum Guide; SAFe — built-in quality; Advanced Software Testing Vol. 2, Test Manager (Black) — distributed, outsourced and insourced testing

## SUS · Sustainability

### SUS-001 — Waste is a defect (must)

Compute, storage, network and token spend that changes no decision is treated and fixed as a defect.

- **Why:** Cost compounds across clients and runs.
- **Applies:** always
- **Enforced by:** doc — docs/sustainability.md; check — usage budgets in every run summary (#350)
- **Sources:** Green Software Foundation — principles of green software engineering; Keystone sustainability (docs/sustainability.md)

### SUS-002 — Lean defaults (must)

Evidence on failure only, bounded retries, early stop, affected-only early runs are the defaults.

- **Why:** Defaults decide most behaviour; lean defaults save by default.
- **Applies:** always
- **Enforced by:** check — sustainability config
- **Sources:** Keystone sustainability (docs/sustainability.md)

### SUS-003 — Budgets are visible (should)

CI minutes, API calls and cloud spend are tracked and capped per client.

- **Why:** Limits hit by surprise stop delivery.
- **Applies:** always
- **Enforced by:** check — usage budgets (#226)
- **Measured by:** [ci-compute-usage](kpis.md#ci-compute-usage)
- **Sources:** Keystone usage budgets (#226)

### SUS-004 — Pin and prune (must)

Tool, image and browser versions are pinned; caches and images are pruned on schedule.

- **Why:** Unpinned versions break silently; unpruned storage grows silently.
- **Applies:** always
- **Enforced by:** check — pinned images, cleanup (#262)
- **Measured by:** [toggle-age](kpis.md#toggle-age)
- **Sources:** Keystone sustainability (docs/sustainability.md) — pinned images, cleanup (#262)

### SUS-005 — Debounce automation (should)

Automations react to events cheaply and do heavy aggregation on a schedule.

- **Why:** Event storms must not multiply cost.
- **Applies:** always
- **Enforced by:** check — board-sync design (#216)
- **Sources:** Keystone board-sync design (#216)

## SEC · Security and privacy of testing

### SEC-001 — Secrets never in code (must)

Credentials come from secret stores or untracked env files, never from code, config or reports.

- **Why:** Leaked secrets are breaches.
- **Applies:** always
- **Enforced by:** check — gitignore .env*, secrets provider (#32)
- **Sources:** CWE-798 — use of hard-coded credentials

### SEC-002 — Evidence is redacted (must)

Headers, tokens and personal data are redacted from evidence before storage.

- **Why:** Test evidence travels widely; it must be safe to share.
- **Applies:** always
- **Enforced by:** check — api module redaction
- **Sources:** GDPR Art. 5 — data minimisation

### SEC-003 — Production is read-only by default (must)

Automated runs against production are read-only, rate-limited and explicitly enabled.

- **Why:** Tests must never harm real users or data.
- **Applies:** always
- **Enforced by:** check — monitor-safe tag (#286); review — run policy
- **Sources:** Keystone synthetic monitoring safety (#286)

### SEC-004 — Supply chain is checked (should)

Dependencies of the framework are audited and updated deliberately.

- **Why:** A test framework is an attack surface too.
- **Applies:** always
- **Enforced by:** check — supply-chain checks (#60), Dependabot
- **Sources:** SLSA — supply-chain levels for software artifacts

### SEC-005 — Least privilege for automation (must)

Automation accounts and tokens have only the permissions their runs need.

- **Why:** Over-privileged test accounts are prime targets.
- **Applies:** always
- **Enforced by:** review — assessment and onboarding; check — workflow permissions check in npm run verify (#385)
- **Sources:** NIST SP 800-53 AC-6 — least privilege

### SEC-006 — Payment systems are scanned and penetration tested on schedule (must)

Internal and external vulnerability scans run at least quarterly and after significant change; penetration tests, including segmentation tests, run at least annually and after significant change; findings are fixed and retested.

- **Why:** PCI DSS requires it, and payment systems are the most attacked surface a client runs.
- **Applies:** any of payments
- **Enforced by:** scaffold — security module (#45); check — rule audit report (#392)
- **Measured by:** [security-findings](kpis.md#security-findings)
- **Sources:** PCI DSS v4.0 req. 11.3 and 11.4

### SEC-007 — Test evidence is attributable and tamper-evident (must)

Test records for regulated releases carry who ran or approved them, when and against which version, are stored immutably with an audit trail, and approvals use controlled electronic signatures.

- **Why:** Regulators accept electronic test evidence only when it is trustworthy, attributable and complete.
- **Applies:** any of medical-device, regulated
- **Enforced by:** check — versioned client deliveries (#364); check — rule audit report (#392)
- **Sources:** FDA 21 CFR Part 11; FDA 21 CFR Part 820; IEC 62304

## AIG · AI governance

### AIG-001 — Deterministic by default (must)

Scaffolding, generation, selection, classification and gates are scripts and rules; no model runs in core, modules, generators, CI or gates.

- **Why:** Repeatable, auditable results are the product.
- **Applies:** always
- **Enforced by:** doc — ADR 0011; review — architecture review; lint — model SDK imports banned outside src/adapters/ai (#385); lint — client repos: @keystone/runtime/eslint preset in npm run verify (#406)
- **Sources:** Keystone ADR 0011 — deterministic by default

### AIG-002 — AI only by client opt-in (must)

AI capabilities exist only as adapters a client explicitly enables in config.

- **Why:** Clients decide their AI and data policies.
- **Applies:** any of ai-enabled
- **Enforced by:** check — supervised AI gateway (#279)
- **Sources:** Keystone ADR 0011 — AI only as a client opt-in adapter; NIST AI Risk Management Framework 1.0 — Govern

### AIG-003 — AI output is a proposal (must)

Anything an AI produces is reviewed by a person and passes the same gates as human work.

- **Why:** Accountability stays with people.
- **Applies:** any of ai-enabled
- **Enforced by:** gate — PR review, test-quality guard (#275)
- **Measured by:** [ai-proposal-acceptance-rate](kpis.md#ai-proposal-acceptance-rate)
- **Sources:** Keystone ADR 0011 — AI output is a proposal people approve; NIST AI Risk Management Framework 1.0 — Manage

### AIG-004 — AI is budgeted and logged (must)

Every AI call is within budget and logged with model, size and cost; personal data is redacted first.

- **Why:** Unbounded AI use is a cost and privacy risk.
- **Applies:** any of ai-enabled
- **Enforced by:** check — AI gateway (#279)
- **Sources:** Keystone ADR 0011 — budgeted, logged AI; NIST AI Risk Management Framework 1.0 — Measure

### AIG-005 — Deterministic fallback (must)

Turning AI off never breaks a run; every AI-assisted step has a deterministic path.

- **Why:** Dependence on a model is fragility.
- **Applies:** any of ai-enabled
- **Enforced by:** review — ADR 0011; gate — verify and CI run every suite with AI off (#385)
- **Sources:** Keystone ADR 0011 — every suite runs with AI off

### AIG-006 — Agents test like people, with a charter (should)

AI agents used for exploration or test generation work to a charter and budget, act through the framework actions, leave the same evidence as a person, and send findings through normal triage and review.

- **Why:** Agentic testing is useful only when its output is as traceable and reviewable as a tester’s.
- **Applies:** any of ai-enabled
- **Enforced by:** check — supervised AI gateway (#279); gate — PR review, test-quality guard (#275)
- **Sources:** Keystone ADR 0011; Advanced Software Testing Vol. 1, Test Analyst (Black) — experience-based techniques

### AIG-007 — AI output is verified adversarially against evidence (should)

An AI-produced artifact or test is reviewed by an independent pass that tries to refute it and grounds every finding in machine-checkable evidence (runs, schemas, acceptance criteria), not in the producer's own account.

- **Why:** A reviewer that confirms rather than refutes adds no assurance.
- **Applies:** any of ai-enabled
- **Enforced by:** review — ADR 0011; doc — keystone-qe sensors and Quality-agent instruction (#622)
- **Measured by:** [review-effectiveness](kpis.md#review-effectiveness), [agent-rework-rate](kpis.md#agent-rework-rate)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — adversarial review contract; NIST AI Risk Management Framework 1.0 — Measure

### AIG-008 — Automated fix loops are bounded and escalate to a person (should)

An agent repairing a failure gets a fixed number of attempts, classifies the root cause and estimates each candidate fix's effort, cost and risk; when the bound is reached it stops and hands the options to a person, who alone decides to give up.

- **Why:** Unbounded self-repair burns budget and hides decisions people should make.
- **Applies:** any of ai-enabled
- **Enforced by:** review — ADR 0011; doc — AI gateway budgets (#279)
- **Measured by:** [feedback-time](kpis.md#feedback-time)
- **Sources:** AWS AI-DLC Workflows 2.x (awslabs/aidlc-workflows, MIT-0) — Build and Test failure-escalation ladder and loop-back; NIST AI Risk Management Framework 1.0 — Manage

## Automation backlog

Rules enforced only by doc or review. Each needs a deterministic check; `must` rules first.

- AUT-009 — Automate by return, not by habit (must)
- AUT-012 — Test tools are qualified where the standard requires (must)
- DEL-001 — Assess before building (must)
- DES-007 — Each technique states its coverage criterion (must)
- DES-008 — Combinations are sampled, not enumerated (must)
- LAY-001 — Test at the lowest effective level (must)
- REQ-001 — Acceptance criteria are testable (must)
- REQ-006 — The test basis is reviewed before it is built (must)
- STR-006 — Testing principles frame every plan (must)
- AIG-007 — AI output is verified adversarially against evidence (should)
- AIG-008 — Automated fix loops are bounded and escalate to a person (should)
- AUT-011 — Tools are piloted before rollout (should)
- DEL-008 — Distributed testing has one plan (should)
- DES-005 — Exploratory sessions complement scripts (may)
- LAY-006 — Structural coverage scales with criticality (should)
- NFR-004 — Non-functional checks are lenses, not suites (should)
- NFR-011 — Usability is evaluated with heuristics and users (should)
- NFR-013 — Performance is compared with a baseline (should)
- REP-008 — Report the cost of quality (should)
- REQ-003 — Testability of the system is assessed (should)
- REQ-004 — Ambiguity is raised, not guessed (should)
- REQ-007 — Test conditions precede test cases (should)
- STR-010 — Test independence matches risk (should)
- STR-011 — The test process improves from measurement (should)
- TQA-005 — Names state behaviour (should)
- TQA-009 — A new test is seen to fail before it passes (should)
