# QA/QE rule base

Generated from `rules/*.json` by `npm run rules:doc`; edit the JSON, not this file. 84 rules in 16 areas — must 59, should 23, may 2.

Each rule states when it applies (profile facts) and how Keystone enforces it. The framework generator selects the applicable rules for a client and writes them into that client's test strategy.

## STR · Strategy and governance

### STR-001 — Risk drives scope (must)

Test scope, depth and order follow assessed business and technical risk, recorded per domain in the client profile.

- **Why:** Effort is finite; risk-based selection puts it where failure costs most.
- **Applies:** always
- **Enforced by:** scaffold — framework generator: risk per domain → matrix (#295); review — engagement assessment (#76)
- **Sources:** ISTQB Foundation 5.2

### STR-002 — Written strategy per engagement (must)

Every client framework ships a test strategy that traces each test type, level, tool and gate to a rule or a stated need.

- **Why:** Choices without reasons drift and cannot be defended to stakeholders.
- **Applies:** always
- **Enforced by:** scaffold — TEST-STRATEGY.md generated (#295)
- **Sources:** ISO/IEC/IEEE 29119-3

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

### STR-005 — Shift left and right (should)

Testing starts at requirements and continues in production through read-only monitors where the risk warrants it.

- **Why:** Defects are cheapest early; some only appear in production.
- **Applies:** any of frequent-releases, performance-critical
- **Enforced by:** doc — test-architecture; scaffold — monitor trigger (#286)
- **Sources:** DORA

## REQ · Requirements and testability

### REQ-001 — Acceptance criteria are testable (must)

Every requirement in scope has acceptance criteria with an observable outcome and an oracle.

- **Why:** Untestable requirements produce untestable software and arguments.
- **Applies:** always
- **Enforced by:** review — testability review (#283)
- **Sources:** ISTQB Foundation 1.4

### REQ-002 — Requirements carry ids (must)

Requirements in scope have stable ids that tests reference with @req tags.

- **Why:** Traceability needs a key on both ends.
- **Applies:** always
- **Enforced by:** lint — tag taxonomy @req (ADR 0009)

### REQ-003 — Testability of the system is assessed (should)

Observability, controllability, stable test ids and environment access are scored at engagement start.

- **Why:** Low testability caps automation value; fixing it early is cheaper than working around it.
- **Applies:** always
- **Enforced by:** review — assessment testability score (#76)

### REQ-004 — Ambiguity is raised, not guessed (should)

Ambiguous or conflicting requirements are raised to the owner before tests encode an interpretation.

- **Why:** Tests that guess turn ambiguity into false confidence.
- **Applies:** always
- **Enforced by:** review — scenario review

### REQ-005 — Requirement coverage is visible (must)

Each run reports which requirements passed, failed or were not tested.

- **Why:** Stakeholders decide on requirements, not on test counts.
- **Applies:** always
- **Enforced by:** check — traceability matrix (#104)

## DES · Test design

### DES-001 — Use explicit design techniques (must)

Cases are derived with named techniques (equivalence classes, boundary values, decision tables, state transitions, pairwise) recorded in the case.

- **Why:** Technique-based design finds more defects with fewer cases and is reviewable.
- **Applies:** always
- **Enforced by:** doc — test design guide (#288); review — case review
- **Sources:** ISTQB Foundation 4.2

### DES-002 — Negative and boundary paths are covered (must)

Every input-bearing operation has negative and boundary cases, not only the happy path.

- **Why:** Most defects live at edges and in error handling.
- **Applies:** any of api, ui
- **Enforced by:** scaffold — negative/boundary generation (#280)

### DES-003 — One case, many suites (must)

A case is written once and tagged into every suite it belongs to; suites are never copies.

- **Why:** Copies diverge; one source keeps maintenance linear.
- **Applies:** always
- **Enforced by:** lint — tag guard (ADR 0009)

### DES-004 — Business journeys are end-to-end (should)

Critical business journeys are covered end to end across UI, API and data.

- **Why:** Integration defects hide between layers that each pass alone.
- **Applies:** always
- **Enforced by:** scaffold — @e2e journeys per domain (#295)

### DES-005 — Exploratory sessions complement scripts (may)

Time-boxed exploratory sessions with charters run on new or risky features and are recorded.

- **Why:** Scripts confirm the known; exploration finds the unknown.
- **Applies:** always
- **Enforced by:** doc — exploratory sessions (#288)

## LAY · Test levels and layers

### LAY-001 — Test at the lowest effective level (must)

Each behaviour is tested at the cheapest level that can detect its failure; UI tests cover journeys, not logic.

- **Why:** Lower levels are faster, more stable and cheaper to maintain.
- **Applies:** always
- **Enforced by:** doc — test-architecture portfolio; review — case review
- **Sources:** Test pyramid (Cohn)

### LAY-002 — API layers L0–L4 (must)

APIs are tested in layers: L0 stability, L1 coverage, L2 contract (generated), L3 module rules, L4 business journeys (written).

- **Why:** Generated layers absorb change; written layers carry intent.
- **Applies:** any of api
- **Enforced by:** lint — @layer tags (ADR 0009); scaffold — api-layers (#22)

### LAY-003 — Contracts come from the spec (must)

When an OpenAPI spec exists, L0–L2 are generated from it at run time and never hand-written.

- **Why:** Hand-written contract tests drift from the spec and repeat work.
- **Applies:** all of openapi
- **Enforced by:** scaffold — api-layers generator (#22)

### LAY-004 — Contract-first between services (should)

Services exchange contracts verified on both sides (spec-driven or consumer-driven).

- **Why:** Integration breaks are caught before deployment, not after.
- **Applies:** any of microservices
- **Enforced by:** scaffold — contract testing (#113)
- **Sources:** Pact

### LAY-005 — Events are tested as contracts (should)

Published events have schemas and are asserted by consumers in tests.

- **Why:** Event-driven systems fail silently when payloads drift.
- **Applies:** any of events
- **Enforced by:** scaffold — messaging module (#48)
- **Sources:** AsyncAPI

## FUN · Functional testing

### FUN-001 — Smoke proves deployability (must)

A small @smoke suite proves each environment is usable after every deploy, in minutes.

- **Why:** Fast signal stops wasted downstream runs on broken environments.
- **Applies:** always
- **Enforced by:** lint — @smoke tag; gate — run policy pr/main (#80)

### FUN-002 — Regression is selective and complete at gates (must)

Regression runs fully at the QA gate and selectively (affected cases) earlier.

- **Why:** Full runs everywhere waste time; selective runs everywhere miss risk.
- **Applies:** always
- **Enforced by:** gate — run policy stage/pre-stage (#80)

### FUN-003 — Assertions check outcomes, not steps (must)

Tests assert business outcomes and observable state, not only that actions completed.

- **Why:** Step-only tests pass while the product is wrong.
- **Applies:** always
- **Enforced by:** lint — test-quality guard (#275); review — case review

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

## NFR · Non-functional testing

### NFR-001 — Performance budgets are explicit (must)

Response time and page-render budgets are defined per critical journey and measured on every QA-gate run.

- **Why:** Without budgets, regressions in speed go unnoticed until users complain.
- **Applies:** any of performance-critical, ui
- **Enforced by:** check — metrics with budgets (web/api modules); scaffold — perf module (#24)
- **Sources:** Google Web Vitals

### NFR-002 — Accessibility is checked on every journey (must)

Automated accessibility checks run as a lens on UI journeys; critical issues fail the gate.

- **Why:** Accessibility is a legal and moral requirement; automated checks catch the common half.
- **Applies:** any of accessibility-required, ui
- **Enforced by:** scaffold — a11y lens (#28)
- **Sources:** WCAG 2.2 AA

### NFR-003 — Security baseline per release (must)

Each release candidate gets a dynamic security baseline and authorization tests on its API.

- **Why:** Common vulnerabilities are cheap to detect and expensive to ship.
- **Applies:** any of api, ui
- **Enforced by:** scaffold — security module (#45), BOLA/injection (#282)
- **Sources:** OWASP Top 10

### NFR-004 — Non-functional checks are lenses, not suites (should)

Render, accessibility, responsive and visual checks run over existing journeys instead of separate suites.

- **Why:** One journey, many results: no duplicated tests.
- **Applies:** always
- **Enforced by:** doc — run once, test many ways (#74)

### NFR-005 — Resilience is verified (should)

Critical journeys are checked under injected latency, errors and outages of dependencies.

- **Why:** Systems fail; graceful degradation must be proven.
- **Applies:** any of microservices, performance-critical
- **Enforced by:** scaffold — resilience testing (#115)
- **Sources:** Release It! (Nygard)

### NFR-006 — Compliance checks for regulated data (must)

Journeys handling regulated or personal data are checked for exposure, consent and audit trails.

- **Why:** Regulatory failures carry fines and trust loss.
- **Applies:** any of regulated, personal-data
- **Enforced by:** scaffold — compliance checks (#287)
- **Sources:** GDPR

## DAT · Test data and environments

### DAT-001 — No real personal data (must)

No real person's data appears in tests, fixtures, code or reports.

- **Why:** Privacy law and client trust; leaks are irreversible.
- **Applies:** always
- **Enforced by:** doc — test data policy (#264); check — PII pattern check (#264)
- **Sources:** GDPR Art. 5

### DAT-002 — Tests create their own data (must)

Each test creates and cleans up the data it needs through factories; seeded data is read, never relied on to be mutable.

- **Why:** Shared mutable data makes tests order-dependent and flaky.
- **Applies:** always
- **Enforced by:** scaffold — data factories (#43)

### DAT-003 — Environments are declared, not assumed (must)

Every environment's URLs, settings and known characteristics are declared in config and validated before runs.

- **Why:** Hidden environment assumptions cause unexplained failures.
- **Applies:** always
- **Enforced by:** check — config schema validation; doc — environment knowledge files (#257)

### DAT-004 — Dependencies are controlled (should)

Third-party and unstable dependencies are mocked, replayed or containerized in automated runs.

- **Why:** Results must depend only on the system under test.
- **Applies:** always
- **Enforced by:** scaffold — network control (#112), compose SUTs (#218)

### DAT-005 — Environments are reproducible (should)

Systems under test for automation can start from pinned images and reset to a known state.

- **Why:** Reproducible environments make failures reproducible.
- **Applies:** any of multi-environment, microservices
- **Enforced by:** scaffold — compose with pinned images (ADR 0008)

## AUT · Automation engineering

### AUT-001 — Layered test architecture (must)

Client code follows tests → flows → ui/api objects → framework, enforced by lint.

- **Why:** Separation keeps change local: one screen, one object; one rule, one flow.
- **Applies:** always
- **Enforced by:** lint — layer rules; scaffold — domain structure (#105)

### AUT-002 — User-facing locators first (must)

Locators use role, label or agreed test ids before text or CSS; XPath and positional selectors are not allowed.

- **Why:** Stable locators are the main cure for UI test fragility.
- **Applies:** any of ui
- **Enforced by:** lint — locator rule (#108)

### AUT-003 — Locators live in one place (must)

Each screen's locators are defined once in its ui object; tests and flows never contain selectors.

- **Why:** Duplicated selectors multiply rework on every UI change.
- **Applies:** any of ui
- **Enforced by:** lint — no raw selectors outside ui objects (#108)

### AUT-004 — Wait on state, never on time (must)

Tests wait for application state with auto-waiting and web-first assertions; fixed sleeps are forbidden.

- **Why:** Time-based waits are both slow and flaky.
- **Applies:** any of ui
- **Enforced by:** lint — ban waitForTimeout (#109)

### AUT-005 — Tests are independent (must)

Each test runs in isolation (fresh context, own data) and passes in any order and in parallel.

- **Why:** Order-dependent tests fail unpredictably and block parallelism.
- **Applies:** always
- **Enforced by:** check — fullyParallel run; scaffold — isolation defaults (#109)

### AUT-006 — Generate what can be derived (must)

Code derivable from a spec, definition or template is generated by scripts; generated files are never edited by hand.

- **Why:** Generation removes repetition and keeps code in sync with its source.
- **Applies:** always
- **Enforced by:** scaffold — generators (#22, #255, #258); review — generated-file headers

### AUT-007 — Configuration is data (must)

Environments, suites, budgets and options are configuration validated by schema, never constants in tests.

- **Why:** One place to change, validated before any run.
- **Applies:** always
- **Enforced by:** check — config schema (core)

### AUT-008 — Reuse through the framework (should)

Cross-client capabilities live in Keystone modules; client folders contain only client knowledge.

- **Why:** Reuse multiplies value across engagements and keeps clients lean.
- **Applies:** always
- **Enforced by:** lint — clients import @framework only

## TQA · Test code quality

### TQA-001 — No hollow tests (must)

Every test asserts a meaningful outcome; tautologies, empty tests and assertion-free tests fail the gate.

- **Why:** Hollow tests create false confidence, whoever wrote them.
- **Applies:** always
- **Enforced by:** lint — test-quality guard (#275)

### TQA-002 — No focused or skipped tests merge (must)

Focused (.only) and skipped tests without a linked card never reach dev.

- **Why:** Focused tests silently shrink suites; unexplained skips hide defects.
- **Applies:** always
- **Enforced by:** lint — forbidOnly + no-skipped-test (#275)

### TQA-003 — Every test is tagged (must)

Every client test carries at least one suite tag from the taxonomy.

- **Why:** Untagged tests fall out of every selection.
- **Applies:** always
- **Enforced by:** lint — tag guard (ADR 0009)

### TQA-004 — Test code is reviewed like product code (must)

Test changes go through pull requests with format, lint, typecheck and review.

- **Why:** Test code is code; unreviewed tests rot.
- **Applies:** always
- **Enforced by:** gate — pre-push gate, PR checks

### TQA-005 — Names state behaviour (should)

Test titles state the behaviour and expected outcome in domain language.

- **Why:** Readable names make reports actionable for non-authors.
- **Applies:** always
- **Enforced by:** review — case review

## EXE · Execution and CI/CD

### EXE-001 — Run policy decides what runs where (must)

Which cases run on each trigger (pre-push, PR, stage, main, nightly) is declared in the run policy, not in workflow files.

- **Why:** Policy as config keeps selection consistent and auditable.
- **Applies:** always
- **Enforced by:** check — run policy (#80)

### EXE-002 — Local first, cloud for shared gates (must)

Heavy and repeated runs happen locally in containers; CI runs only shared gates.

- **Why:** Cloud minutes and quotas are finite; local runs are free and fast.
- **Applies:** always
- **Enforced by:** doc — ADR 0010; gate — pre-push gate

### EXE-003 — Fail fast and stop early (must)

Runs stop after a failure budget and run cheap checks before expensive ones.

- **Why:** A broken build should cost seconds, not an hour.
- **Applies:** always
- **Enforced by:** check — maxFailures, pre-push order

### EXE-004 — Flaky tests are quarantined and fixed (must)

Tests passing only on retry are quarantined with a card and fixed or deleted within two weeks.

- **Why:** Flakiness destroys trust in every result.
- **Applies:** always
- **Enforced by:** check — flaky detector (#109); lint — @quarantine tag

### EXE-005 — Results are identical across targets (should)

The same selection gives the same results locally, in containers and in CI, from pinned images and versions.

- **Why:** If results depend on the machine, they prove nothing.
- **Applies:** always
- **Enforced by:** check — runner image pinned to lockfile (#219)

## DEF · Defects and triage

### DEF-001 — Every failure carries evidence (must)

A failure includes expected vs actual, the step, the request/response or screenshot and a replay.

- **Why:** Evidence turns minutes of reproduction into seconds of reading.
- **Applies:** always
- **Enforced by:** check — failure evidence (api/web modules, #106)

### DEF-002 — Known failures are registered, not ignored (must)

Known defects skip only the cases they break, per environment, linked to a bug, reviewed by a person.

- **Why:** Red must mean new; silent skips hide regressions.
- **Applies:** always
- **Enforced by:** check — known-failures registry (#256)

### DEF-003 — Failures are classified (should)

Each failure is labelled product, test, environment, data or flaky by rules before triage.

- **Why:** Correct routing halves triage time.
- **Applies:** always
- **Enforced by:** check — failure classification (#277)

### DEF-004 — Defects are filed reproducibly (should)

Filed defects include steps, environment, data, evidence bundle and requirement.

- **Why:** Unreproducible defects bounce between teams.
- **Applies:** always
- **Enforced by:** scaffold — issue bundles (#29)
- **Sources:** ISTQB Foundation 5.5

### DEF-005 — Recurring failures reuse known fixes (may)

Recurring failure signatures are matched to curated fixes.

- **Why:** Teams stop solving the same problem twice.
- **Applies:** always
- **Enforced by:** check — failure knowledge base (#278)

## REP · Reporting and metrics

### REP-001 — One results model (must)

All tools report into one results model; summaries, dashboards and agents read only from it.

- **Why:** One source of truth makes every report consistent.
- **Applies:** always
- **Enforced by:** check — results model (core)

### REP-002 — Summaries for decisions, details on demand (must)

Every run produces a short summary; full reports are kept only for failures.

- **Why:** Decision makers need signal, not volume.
- **Applies:** always
- **Enforced by:** check — agent summary, failure-only artifacts

### REP-003 — Trends over snapshots (should)

Flaky rate, duration, budget breaches and pass rate are tracked across runs.

- **Why:** Single runs mislead; trends reveal drift.
- **Applies:** always
- **Enforced by:** check — run trends (#61), local history (#224)

### REP-004 — Release decisions are evidence-based (must)

Each release gets a go, conditional or no-go verdict with the risks and evidence behind it.

- **Why:** Release decisions should rest on data, not optimism.
- **Applies:** always
- **Enforced by:** gate — release quality gate (#276)

### REP-005 — Report in the client's tools (should)

Results reach the client's chat, test management and dashboards through adapters.

- **Why:** Quality information is used where teams already work.
- **Applies:** always
- **Enforced by:** scaffold — notifiers (#30), test management (#117)

## DEL · Delivery and engagement

### DEL-001 — Assess before building (must)

Every engagement starts with a scored assessment of the client's systems, risks, tools and team.

- **Why:** Building before understanding produces the wrong framework.
- **Applies:** always
- **Enforced by:** review — assessment (#76)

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

### DEL-004 — Teams can own it after handover (must)

Every delivery includes onboarding, glossary, contributing guide and local-first runs.

- **Why:** A framework only the vendor can run is a liability.
- **Applies:** always
- **Enforced by:** doc — onboarding playbook (#62)

### DEL-005 — Upgrades are routine (should)

Clients receive framework upgrades through framework-only exports without touching their tests.

- **Why:** Frozen frameworks rot; painful upgrades never happen.
- **Applies:** always
- **Enforced by:** check — --framework-only export

## SUS · Sustainability

### SUS-001 — Waste is a defect (must)

Compute, storage, network and token spend that changes no decision is treated and fixed as a defect.

- **Why:** Cost compounds across clients and runs.
- **Applies:** always
- **Enforced by:** doc — docs/sustainability.md

### SUS-002 — Lean defaults (must)

Evidence on failure only, bounded retries, early stop, affected-only early runs are the defaults.

- **Why:** Defaults decide most behaviour; lean defaults save by default.
- **Applies:** always
- **Enforced by:** check — sustainability config

### SUS-003 — Budgets are visible (should)

CI minutes, API calls and cloud spend are tracked and capped per client.

- **Why:** Limits hit by surprise stop delivery.
- **Applies:** always
- **Enforced by:** check — usage budgets (#226)

### SUS-004 — Pin and prune (must)

Tool, image and browser versions are pinned; caches and images are pruned on schedule.

- **Why:** Unpinned versions break silently; unpruned storage grows silently.
- **Applies:** always
- **Enforced by:** check — pinned images, cleanup (#262)

### SUS-005 — Debounce automation (should)

Automations react to events cheaply and do heavy aggregation on a schedule.

- **Why:** Event storms must not multiply cost.
- **Applies:** always
- **Enforced by:** check — board-sync design (#216)

## SEC · Security and privacy of testing

### SEC-001 — Secrets never in code (must)

Credentials come from secret stores or untracked env files, never from code, config or reports.

- **Why:** Leaked secrets are breaches.
- **Applies:** always
- **Enforced by:** check — gitignore .env*, secrets provider (#32)

### SEC-002 — Evidence is redacted (must)

Headers, tokens and personal data are redacted from evidence before storage.

- **Why:** Test evidence travels widely; it must be safe to share.
- **Applies:** always
- **Enforced by:** check — api module redaction

### SEC-003 — Production is read-only by default (must)

Automated runs against production are read-only, rate-limited and explicitly enabled.

- **Why:** Tests must never harm real users or data.
- **Applies:** always
- **Enforced by:** check — monitor-safe tag (#286); review — run policy

### SEC-004 — Supply chain is checked (should)

Dependencies of the framework are audited and updated deliberately.

- **Why:** A test framework is an attack surface too.
- **Applies:** always
- **Enforced by:** check — supply-chain checks (#60), Dependabot

### SEC-005 — Least privilege for automation (must)

Automation accounts and tokens have only the permissions their runs need.

- **Why:** Over-privileged test accounts are prime targets.
- **Applies:** always
- **Enforced by:** review — assessment and onboarding

## AIG · AI governance

### AIG-001 — Deterministic by default (must)

Scaffolding, generation, selection, classification and gates are scripts and rules; no model runs in core, modules, generators, CI or gates.

- **Why:** Repeatable, auditable results are the product.
- **Applies:** always
- **Enforced by:** doc — ADR 0011; review — architecture review

### AIG-002 — AI only by client opt-in (must)

AI capabilities exist only as adapters a client explicitly enables in config.

- **Why:** Clients decide their AI and data policies.
- **Applies:** any of ai-enabled
- **Enforced by:** check — supervised AI gateway (#279)

### AIG-003 — AI output is a proposal (must)

Anything an AI produces is reviewed by a person and passes the same gates as human work.

- **Why:** Accountability stays with people.
- **Applies:** any of ai-enabled
- **Enforced by:** gate — PR review, test-quality guard (#275)

### AIG-004 — AI is budgeted and logged (must)

Every AI call is within budget and logged with model, size and cost; personal data is redacted first.

- **Why:** Unbounded AI use is a cost and privacy risk.
- **Applies:** any of ai-enabled
- **Enforced by:** check — AI gateway (#279)

### AIG-005 — Deterministic fallback (must)

Turning AI off never breaks a run; every AI-assisted step has a deterministic path.

- **Why:** Dependence on a model is fragility.
- **Applies:** any of ai-enabled
- **Enforced by:** review — ADR 0011
