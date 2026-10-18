# QA KPI catalogue

Generated from `catalogue/kpis.json` by `npm run rules:doc`; edit the JSON, not this file. 72 KPIs in 8 families; Keystone computes 33, 3 need figures the engagement reports, 36 planned on the card named.

Each KPI answers one question and measures at least one rule ([rule base](rules.md)). Engagements pick a balanced set (REP-009) in the profile plan, set targets and owners, and review them at every release. Targets are starting points to tune per client.

`npm run kpis -- --client <name>` (`npx keystone kpis`) computes the built KPIs from run results, suite and `@monitor` run history, deployment events, defect records (`defects.json`, [defect records](defects.md)), the profile plan and git, plus imported lcov (`--lcov --base`) and Stryker (`--mutation`) reports, and writes `reports/kpis.md` beside each target. Pipelines record deployments for the DORA keys with `npm run deploy -- --client <c> --env production --status success|failed|restored [--kind fix]` (`npx keystone deploy`).

## Product quality

### escaped-defects

**Escaped defects** — How many defects reach users, and how severe are they?

- **Formula:** defects found in production per release, by severity
- **Better:** lower · **Starting target:** no critical; high trending down
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-008, FUN-008, REP-004, TQA-008
- **SDLC phase:** operations · **Layer:** process · **Shift:** right
- **Bottleneck signal:** Defects reach users: the gates upstream let them through; look at which phase each escape should have been caught in.
- **Usual root causes:** regression scope missed the changed area; no test for the failing path or data; environment unlike production
- **Owner's matrix:** Defect Leakage Rate — target < 5%; =(Bugs_Reported_By_Live_End_Users / (Total_QA_Pre_Release_Bugs + User_Bugs)) * 100
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics; ISO/IEC 25023; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### defect-density

**Defect density** — Which components need more testing or redesign?

- **Formula:** confirmed defects / size (KLOC, function points or delivered stories), per component
- **Better:** lower
- **Data:** defect-tracker · **Keystone:** reported — engagement reports size (KLOC, function points or stories) per component
- **Measures rules:** REP-007, STR-007
- **SDLC phase:** test
- **Bottleneck signal:** Defects cluster in a few modules: those modules carry the risk and need design attention, not more tests.
- **Usual root causes:** complex or churning modules; unclear requirements for the area; missing unit tests
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics; Software Testing Foundations (Spillner, Linz, Schaefer) — testing principles (defect clustering); ISO/IEC 25023

### open-defects-by-severity

**Open defects by severity** — Is the release candidate fit to ship?

- **Formula:** open confirmed defects at the release candidate, by severity
- **Better:** lower · **Starting target:** no critical or high without an accepted risk
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-007, STR-008
- **SDLC phase:** test
- **Bottleneck signal:** High-severity defects stay open: the release is at risk and the fix flow is the bottleneck.
- **Usual root causes:** fix capacity below arrival rate; defects lack reproduction; priority not agreed
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — exit criteria

### a11y-violations

**Accessibility violations** — Can every user complete the key journeys?

- **Formula:** WCAG A and AA violations per journey, by impact
- **Better:** lower · **Starting target:** no serious or critical
- **Data:** run-history · **Keystone:** planned — #28
- **Measures rules:** NFR-002
- **SDLC phase:** test
- **Bottleneck signal:** Accessibility violations grow: components are built without accessible patterns.
- **Usual root causes:** no accessible component library; checks not in the pipeline; designs without contrast and focus rules
- **Sources:** WCAG 2.2; Advanced Software Testing Vol. 1, Test Analyst (Black) — accessibility

### security-findings

**Open security findings** — Is the attack surface under control?

- **Formula:** open vulnerabilities by severity and age
- **Better:** lower · **Starting target:** no high or critical at release
- **Data:** run-history · **Keystone:** built — npm run gate (high findings block); npm run kpis (#396)
- **Measures rules:** NFR-003, SEC-006
- **SDLC phase:** code · **Layer:** non-functional · **Shift:** left
- **Bottleneck signal:** Security findings accumulate: insecure patterns enter the code faster than they are fixed.
- **Usual root causes:** no static analysis gate on commit; vulnerable dependencies not pinned or updated; secure coding practice not reviewed
- **Owner's matrix:** SAST Security Vulnerability Index — target 0 Blocker / High; Pre-commit source scanners searching for code injection paths, open secrets, or CVE flaws.
- **Sources:** OWASP Top 10; PCI DSS v4.0 req. 6 and 11; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — security; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### perf-budget-compliance

**Performance budget compliance** — Do journeys stay within their agreed response budgets?

- **Formula:** measured journeys within their p95 or Web Vitals budget / measured journeys
- **Better:** higher · **Starting target:** 100%
- **Data:** run-history · **Keystone:** built — perf module budgets in the run summary
- **Measures rules:** NFR-001, NFR-008, NFR-012, NFR-013
- **SDLC phase:** test
- **Bottleneck signal:** Budgets are breached: a change made a journey slower; compare with the baseline to find the commit.
- **Usual root causes:** unbounded queries or N+1 calls; missing cache or index; heavier assets
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — performance efficiency; Google Web Vitals

### nfr-privacy-regulatory-score

**NFR Privacy & Regulatory Score** — Are the privacy and regulatory requirements defined and verified?

- **Formula:** Threat modeling checklists verified against global security frameworks (GDPR, HIPAA).
- **Better:** higher · **Starting target:** 100% Pass
- **Data:** profile · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** NFR-006
- **SDLC phase:** requirements · **Layer:** non-functional · **Shift:** left
- **Bottleneck signal:** Compliance Bottleneck: Architecture stalls delay engineering sprint lifecycles.
- **Usual root causes:** regulations not mapped to requirements; no data classification; checks only before release
- **Owner's matrix:** NFR Privacy & Regulatory Score — target 100% Pass; Threat modeling checklists verified against global security frameworks (GDPR, HIPAA).
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); ISO/IEC 25010 — security

### complexity-ceiling

**Cognitive & Cyclomatic Complexity Ceiling** — Is code complexity kept below the ceiling that makes it testable?

- **Formula:** Code analyzer metrics flagging deeply nested execution branches or unmaintainable logical files.
- **Better:** lower · **Starting target:** Static Baseline
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** TQA-006
- **SDLC phase:** code · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Maintenance Block: Source layouts are too tangled to support robust automated assertions.
- **Usual root causes:** no static analysis gate; large functions; branching logic grows unchecked
- **Owner's matrix:** Cognitive & Cyclomatic Complexity Ceiling — target Static Baseline; Code analyzer metrics flagging deeply nested execution branches or unmaintainable logical files.
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); McCabe, A Complexity Measure, IEEE TSE 1976; Campbell, Cognitive Complexity, SonarSource 2018

### api-contract-breakage-rate

**API Contract Breakage Rate** — How often does a change break a published API contract?

- **Formula:** Count of cross-component or frontend/backend integration pipeline builds crashing per sprint.
- **Better:** lower · **Starting target:** 0%
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** LAY-004
- **SDLC phase:** integration · **Layer:** non-functional · **Shift:** left
- **Bottleneck signal:** Architectural Bottleneck: Breaking microservice contracts lack explicit schema registry blocks.
- **Usual root causes:** no consumer-driven contract tests; schema changes without versioning; contracts not from the spec
- **Owner's matrix:** API Contract Breakage Rate — target 0%; Count of cross-component or frontend/backend integration pipeline builds crashing per sprint.
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Pact — consumer-driven contract testing

### benchmark-latency-stability

**Micro-Benchmark Latency Stability** — Do hot paths keep their latency from build to build?

- **Formula:** =(Current_Component_API_Latency - Historical_Baseline_API_Latency) / Historical_Baseline_API_Latency
- **Better:** lower · **Starting target:** < 5% Variance
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** NFR-013
- **SDLC phase:** integration · **Layer:** non-functional · **Shift:** left
- **Bottleneck signal:** Performance Drift: Sub-optimal database queries or heavy memory spikes introduced at the PR level.
- **Usual root causes:** regression in a hot path; noisy benchmark environment; no baseline
- **Owner's matrix:** Micro-Benchmark Latency Stability — target < 5% Variance; =(Current_Component_API_Latency - Historical_Baseline_API_Latency) / Historical_Baseline_API_Latency
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### saturation-threshold

**Stress & Peak Saturation Threshold** — At what load does the system saturate, and is it above the expected peak?

- **Formula:** JMeter / k6 scale check mapping max concurrent load thresholds before memory saturation crashes nodes.
- **Better:** higher · **Starting target:** 2x Capacity
- **Data:** run-history · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** NFR-008
- **SDLC phase:** test · **Layer:** non-functional · **Shift:** left
- **Bottleneck signal:** Scalability Failure: The application outgrows its execution bounds during sudden traffic events.
- **Usual root causes:** capacity not modelled; resource limits; contention under load
- **Owner's matrix:** Stress & Peak Saturation Scalability Threshold — target 2x Capacity; JMeter / k6 scale check mapping max concurrent load thresholds before memory saturation crashes nodes.
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Molyneaux, The Art of Application Performance Testing

### dast-runtime-findings

**DAST Container Runtime Cleanliness** — Does the running build pass dynamic security scanning?

- **Formula:** Continuous vulnerability checks scanning production docker containers for active network vulnerabilities.
- **Better:** lower · **Starting target:** 0 Vulnerabilities
- **Data:** run-history · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** NFR-003
- **SDLC phase:** release · **Layer:** non-functional · **Shift:** right
- **Bottleneck signal:** Infrastructure Security Breach: Active cloud clusters exhibit configuration exposures at runtime.
- **Usual root causes:** vulnerable runtime configuration; exposed endpoints; unpatched base images
- **Owner's matrix:** DAST Container Runtime Cleanliness — target 0 Vulnerabilities; Continuous vulnerability checks scanning production docker containers for active network vulnerabilities.
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); OWASP ZAP; OWASP Top 10

## Coverage and progress

### requirement-coverage

**Requirement coverage** — Which requirements are verified, failing or untested?

- **Formula:** requirements with a passing tagged test / requirements in scope
- **Better:** higher · **Starting target:** 100% of must requirements
- **Data:** run-history · **Keystone:** built — traceability matrix (#104), npm run gate; npm run kpis (#391)
- **Measures rules:** REQ-005, REQ-009, STR-016, STR-017
- **SDLC phase:** requirements · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Requirements without tests: the gap between what was asked and what is checked; orphans in either direction.
- **Usual root causes:** acceptance criteria not testable; tests written without requirement ids; late scope changes
- **Owner's matrix:** Requirement Test Code Traceability Matrix / Coverage — target 100%; =(Requirements_Mapped_To_Active_Test_Scripts / Total_Functional_Requirements) * 100
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring; ISO/IEC/IEEE 29119-3; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### risk-coverage

**Risk coverage** — How much of the product risk has been mitigated by passing tests?

- **Formula:** sum of risk scores whose mitigation tests passed / total risk score
- **Better:** higher · **Starting target:** 100% of high risks
- **Data:** profile · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** REP-006, STR-001
- **SDLC phase:** requirements
- **Bottleneck signal:** High risks without tests: testing effort is not where the business risk is.
- **Usual root causes:** risks not scored or owned; plan built from features, not risks; risk register not re-assessed
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — risk-based testing; Advanced Software Testing Vol. 1, Test Analyst (Black) — risk-based testing

### test-execution-progress

**Test execution progress** — Will testing finish against its exit criteria on time?

- **Formula:** executed / planned and passed / planned cases per cycle
- **Better:** higher
- **Data:** run-history · **Keystone:** built — npm run kpis (#396)
- **Measures rules:** STR-008
- **SDLC phase:** test
- **Bottleneck signal:** Execution falls behind plan: the test phase is the bottleneck; look at blocked cases and environments.
- **Usual root causes:** environment or data blocked; defects blocking execution; underestimated effort
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring and control

### automation-coverage

**Regression automation coverage** — How much of the regression risk is checked on every change?

- **Formula:** automated regression cases / regression cases in scope, weighted by risk
- **Better:** higher
- **Data:** run-history · **Keystone:** reported — engagement reports the regression cases in scope, manual ones included
- **Measures rules:** AUT-009
- **SDLC phase:** integration · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Manual effort stays high on stable, repeated paths: automation is not where the return is.
- **Usual root causes:** automation backlog not prioritised by return; unstable UI blocking automation; skills or framework gaps
- **Owner's matrix:** Automated vs. Manual E2E Coverage Ratio — target > 70% Automated; =(Automated_E2E_Test_Scenarios / Total_E2E_Test_Scenarios_Manual_Plus_Auto) * 100
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — test automation; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### changed-code-coverage

**Changed-code coverage** — Is new or changed code exercised by tests before it merges?

- **Formula:** changed decisions (branches) exercised by tests / changed decisions
- **Better:** higher · **Starting target:** 80% decision coverage, raised by risk
- **Data:** ci · **Keystone:** built — npm run kpis --lcov --base (#396)
- **Measures rules:** LAY-006, LAY-010
- **SDLC phase:** code
- **Bottleneck signal:** Changed lines ship untested: new code is the riskiest code.
- **Usual root causes:** tests not part of the change; untestable design; coverage gate missing
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — structure-based testing; Software Testing Foundations (Spillner, Linz, Schaefer) — white-box techniques

### platform-coverage

**Platform coverage** — Are the declared supported platforms actually tested?

- **Formula:** declared platforms with a passing run / declared platforms
- **Better:** higher · **Starting target:** 100%
- **Data:** profile · **Keystone:** built — npm run kpis (#396)
- **Measures rules:** NFR-010
- **SDLC phase:** test
- **Bottleneck signal:** Supported platforms go untested: users on those devices or browsers find the defects.
- **Usual root causes:** platform matrix not declared; device lab cost; no sampling strategy
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — portability

### requirement-ac-met-rate

**Requirement vs. AC Met Rate** — Do delivered features meet their acceptance criteria?

- **Formula:** =(User_Stories_With_Fully_Passed_AC / Total_User_Stories_In_Release) * 100
- **Better:** higher · **Starting target:** 100% at Sprint Lock
- **Data:** run-history · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** REQ-001
- **SDLC phase:** requirements · **Layer:** business · **Shift:** left
- **Bottleneck signal:** Requirements Bottleneck: Features fail downstream due to misaligned business intent.
- **Usual root causes:** acceptance criteria not testable; criteria not automated; scope drift
- **Owner's matrix:** Requirement vs. AC Met Rate — target 100% at Sprint Lock; =(User_Stories_With_Fully_Passed_AC / Total_User_Stories_In_Release) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### bdd-compliance-index

**BDD Compliance Index** — Are stories specified by executable examples?

- **Formula:** =(User_Stories_With_Gherkin_Given_When_Then / Total_Stories) * 100
- **Better:** higher · **Starting target:** > 90%
- **Data:** run-history · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** REQ-008
- **SDLC phase:** requirements · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Automation Friction: Backlogs cannot be directly transformed into test frameworks.
- **Usual root causes:** examples written after the code; scenarios not run in the pipeline; imperative, UI-level steps
- **Owner's matrix:** BDD Compliance Index — target > 90%; =(User_Stories_With_Gherkin_Given_When_Then / Total_Stories) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Smart & Molak, BDD in Action, 2nd ed.

### code-coverage

**Unit & Integration Code Coverage** — How much of the code do unit and integration tests execute?

- **Formula:** =(Lines_Of_Code_Executed_By_Unit_Tests / Total_Lines_Of_Executable_Code) * 100
- **Better:** higher · **Starting target:** >= 80%
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** LAY-006
- **SDLC phase:** code · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Technical Debt Drop: Complex algorithmic shifts move to active codebases unverified.
- **Usual root causes:** untestable design; tests not part of the change; coverage not reported
- **Owner's matrix:** Unit & Integration Code Coverage — target >= 80%; =(Lines_Of_Code_Executed_By_Unit_Tests / Total_Lines_Of_Executable_Code) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); ISTQB CTFL — white-box coverage

### main-vs-alternative-paths

**E2E Main vs. Alternative Paths Ratio** — Are alternative and negative paths tested, not only the happy path?

- **Formula:** =(Alternative_And_Negative_Test_Scenarios / Total_Functional_Test_Scenarios) * 100
- **Better:** target · **Starting target:** 60% Main / 40% Alt
- **Data:** run-history · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** DES-002
- **SDLC phase:** test · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Edge-Case Blindspot: Teams over-test happy paths while real user errors bypass gates.
- **Usual root causes:** happy-path bias; no negative or boundary design; end-to-end used for unit-level checks
- **Owner's matrix:** Number of E2E Main Paths vs. Alternative Paths Ratio — target 60% Main / 40% Alt; =(Alternative_And_Negative_Test_Scenarios / Total_Functional_Test_Scenarios) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### permutation-data-coverage

**Test Permutations vs. Data Combinations** — Are the important combinations of inputs and data covered without enumerating all?

- **Formula:** =(Executed_Boundary_Data_Combinations / Theoretical_Path_Permutations_Planned) * 100
- **Better:** higher · **Starting target:** > 95% Realized
- **Data:** run-history · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** DES-008
- **SDLC phase:** test · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Data Gap: Logic parameters break when boundary values or real-world inputs enter fields.
- **Usual root causes:** no combinatorial design; data not parameterised; combinations chosen ad hoc
- **Owner's matrix:** Test Permutations vs. Data Combinations Matrix — target > 95% Realized; =(Executed_Boundary_Data_Combinations / Theoretical_Path_Permutations_Planned) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Kuhn, Kacker & Lei, Introduction to Combinatorial Testing

### test-data-readiness

**Test data readiness** — Is the data each planned test needs available when the run starts?

- **Formula:** planned cases with their data ready at run start / planned cases
- **Better:** higher · **Starting target:** 100% at gate runs
- **Data:** run-history · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** DAT-002
- **SDLC phase:** test
- **Bottleneck signal:** Runs wait on data or fail on missing records: data provisioning is the bottleneck.
- **Usual root causes:** shared mutable data; manual data requests; no factories or seeding
- **Sources:** ISTQB CTAL-TM — test data management

## Test effectiveness

### defect-detection-percentage

**Defect detection percentage (DDP)** — How good is testing at finding defects before users do?

- **Formula:** defects found before release / (found before + found in production within 90 days)
- **Better:** higher · **Starting target:** 90% or better, tuned by risk
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-008, REP-009
- **SDLC phase:** test · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Low DDP: the test phase finds too few of the defects; escapes to later phases cost more.
- **Usual root causes:** weak test design techniques; regression scope too narrow; late test basis review
- **Owner's matrix:** Defect Detection Percentage (DDP) per Cycle — target > 85%; =(Bugs_Caught_In_Current_Testing_Phase / (Bugs_Caught_In_Phase + Bugs_Escaped_To_Production)) * 100
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### phase-containment

**Phase containment** — Where do defects leak from the phase that introduced them?

- **Formula:** defects found in the phase they were introduced / defects introduced in that phase
- **Better:** higher
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-008, REQ-006, STR-018
- **SDLC phase:** test
- **Bottleneck signal:** Defects escape the phase that introduced them: that phase's reviews and tests are the root-cause location.
- **Usual root causes:** no reviews of requirements or design; unit tests thin; phase recorded wrongly
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect management; IEEE 1044

### review-effectiveness

**Review effectiveness** — Do reviews find defects early enough to pay for themselves?

- **Formula:** defects found by reviews / defects found before release
- **Better:** higher
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** AIG-007, REQ-006
- **SDLC phase:** code
- **Bottleneck signal:** Reviews find little: they are rubber stamps; defects surface later at higher cost.
- **Usual root causes:** review checklists missing; too much change per review; no time allotted
- **Sources:** ISO/IEC 20246; Software Testing Foundations (Spillner, Linz, Schaefer) — reviews

### defect-rejection-rate

**Defect rejection rate** — Are defect reports accurate and reproducible?

- **Formula:** reports rejected as not a defect or duplicate / all reports
- **Better:** lower · **Starting target:** 10% or less
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-004
- **SDLC phase:** test · **Layer:** process · **Shift:** left
- **Bottleneck signal:** Many defects rejected: reports lack reproduction or testers and developers disagree on expected behaviour.
- **Usual root causes:** missing evidence or steps; ambiguous requirements; environment differences
- **Owner's matrix:** Defect Rejection / Remark-to-Submission Ratio — target < 5%; =(Bugs_Marked_As_Not_A_Bug_Or_Duplicate / Total_Bugs_Submitted_By_QA) * 100
- **Sources:** Advanced Software Testing Vol. 1, Test Analyst (Black) — defect management; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### mutation-score

**Mutation score** — Would the tests notice if critical logic were wrong?

- **Formula:** killed mutants / viable mutants, on critical components
- **Better:** higher
- **Data:** ci · **Keystone:** built — npm run kpis --mutation, Stryker report (#396)
- **Measures rules:** TQA-001, TQA-009
- **SDLC phase:** code
- **Bottleneck signal:** Mutants survive: tests execute code without checking its outcome (hollow tests).
- **Usual root causes:** assertions on steps, not outcomes; missing boundary assertions; over-mocked units
- **Sources:** Jia and Harman, mutation testing survey (2011)

### requirements-ambiguity-ratio

**Requirements Ambiguity Ratio** — How much of the test basis is too vague to test?

- **Formula:** =(User_Stories_With_Greater_Than_3_Dev_QA_Comments / Total_Stories) * 100
- **Better:** lower · **Starting target:** < 10%
- **Data:** engagement · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** REQ-004
- **SDLC phase:** requirements · **Layer:** business · **Shift:** left
- **Bottleneck signal:** Process Friction: Story requirements are half-baked; devs must design on the fly.
- **Usual root causes:** vague words and missing examples; no review before build; no testability check
- **Owner's matrix:** Requirements Ambiguity Ratio — target < 10%; =(User_Stories_With_Greater_Than_3_Dev_QA_Comments / Total_Stories) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### three-amigos-signoff-rate

**Amigos Alignment Sign-off Rate** — Do business, development and test agree on each story before it is built?

- **Formula:** =(Stories_With_Three_Amigos_Approval / Total_Stories_In_Sprint) * 100
- **Better:** higher · **Starting target:** 100%
- **Data:** engagement · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** REQ-006
- **SDLC phase:** requirements · **Layer:** business · **Shift:** left
- **Bottleneck signal:** Governance Gap: Skipping cross-functional alignment breaks downstream validation profiles.
- **Usual root causes:** sessions skipped under time pressure; roles missing; no definition of ready
- **Owner's matrix:** Amigos Alignment Sign-off Rate — target 100%; =(Stories_With_Three_Amigos_Approval / Total_Stories_In_Sprint) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Agile Alliance glossary — Three Amigos (Dinwiddie)

### defects-per-test-case

**Defects vs. Test Cases Ratio** — How many defects does each test case find?

- **Formula:** =Total_Discovered_Bugs / Total_Executed_Test_Cases
- **Better:** target · **Starting target:** < 1:10 Ratio
- **Data:** defect-tracker · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** DES-007
- **SDLC phase:** test · **Layer:** process · **Shift:** left
- **Bottleneck signal:** Stability Alert: Bug counts approaching test volumes signal code infrastructure collapse.
- **Usual root causes:** redundant cases; weak techniques; untested risky areas
- **Owner's matrix:** Number of Defects < Number of Test Cases Ratio — target < 1:10 Ratio; =Total_Discovered_Bugs / Total_Executed_Test_Cases
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### requirements-volatility

**Requirements volatility** — How much of the agreed scope changes after work starts?

- **Formula:** requirements added, changed or removed after sprint or phase start / requirements at start
- **Better:** lower · **Starting target:** below 10% per iteration
- **Data:** engagement · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** STR-004
- **SDLC phase:** requirements
- **Bottleneck signal:** Scope churns after work starts: planning and refinement are the bottleneck; rework and test rewrites follow.
- **Usual root causes:** stories not ready; stakeholders not aligned; discovery done during delivery
- **Sources:** ISTQB CTAL-TM — requirements metrics; Wiegers & Beatty, Software Requirements, 3rd ed.

### ai-proposal-acceptance-rate

**AI proposal acceptance rate** — How many AI-produced proposals (tests, fixes, analyses) do people accept after review?

- **Formula:** AI proposals accepted unchanged or with minor edits / AI proposals reviewed
- **Better:** higher · **Starting target:** tracked per agent and task type; investigate below 50%
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** AIG-003
- **SDLC phase:** governance
- **Bottleneck signal:** Most AI proposals are rejected: the agent lacks context or its task is ill-defined; review cost exceeds value.
- **Usual root causes:** missing context or skills; task too broad; wrong model for the task
- **Sources:** Keystone ADR 0011 — AI output is a proposal; DORA, Accelerate State of DevOps 2024 — AI adoption

### agent-rework-rate

**Agent rework rate** — How often does work done by an agent need rework after review or failing checks?

- **Formula:** agent tasks reopened or redone / agent tasks completed
- **Better:** lower · **Starting target:** below 20%
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** AIG-007
- **SDLC phase:** governance
- **Bottleneck signal:** Agent work comes back: verification against evidence is missing or the agent repeats a known mistake.
- **Usual root causes:** no adversarial verification; issue log not consulted; unclear acceptance criteria
- **Sources:** Keystone ADR 0011 — supervised agents; Forsgren et al., The SPACE of Developer Productivity, ACM Queue 2021

## Defect flow

### defect-find-fix-trend

**Defect find and fix trend** — Is the product converging towards release quality?

- **Formula:** new versus closed defects per period, by severity
- **Better:** target · **Starting target:** closure at or above arrival in the final cycles
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** STR-008
- **SDLC phase:** test
- **Bottleneck signal:** Arrivals outpace fixes: the backlog grows and the release date is at risk.
- **Usual root causes:** fix capacity; late defect discovery; regressions from fixes
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring and control

### defect-age

**Defect age** — Are important defects fixed quickly enough?

- **Formula:** mean days open, by severity
- **Better:** lower
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-006
- **SDLC phase:** test · **Layer:** process · **Shift:** left
- **Bottleneck signal:** Defects age past their SLA: triage or fix flow is the bottleneck.
- **Usual root causes:** no triage cadence; unclear ownership; defects blocked on environments or decisions
- **Owner's matrix:** Open Defect Ageing SLA — target < 48 Hours; =Current_Date_Time - Bug_Creation_Date_Time
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### defect-reopen-rate

**Defect reopen rate** — Do fixes stick?

- **Formula:** defects reopened after confirmation / defects closed
- **Better:** lower · **Starting target:** 5% or less
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** FUN-006
- **SDLC phase:** test
- **Bottleneck signal:** Fixed defects come back: fixes are not confirmed or guarded by a regression test.
- **Usual root causes:** fix addresses the symptom; no confirmation test; regression test not added
- **Sources:** Advanced Software Testing Vol. 1, Test Analyst (Black) — defect management

### failure-cause-mix

**Failure cause mix** — How much triage time goes on failures that are not product defects?

- **Formula:** failures by cause (product, test, environment, data) / all failures
- **Better:** lower · **Starting target:** non-product causes trending down
- **Data:** run-history · **Keystone:** built — npm run failures (#344)
- **Measures rules:** DEF-003
- **SDLC phase:** integration
- **Bottleneck signal:** Failures are mostly environment, data or test faults rather than product bugs: the pipeline itself is the bottleneck.
- **Usual root causes:** shared or drifting environments; tests depend on each other or on data; brittle locators
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect management

### defect-rework-velocity

**Defect-to-Rework Velocity Ratio** — How much development effort goes into reworking defects instead of new work?

- **Formula:** =(Time_Spent_On_Bug_Fixes / Total_Development_Time_In_Sprint) * 100
- **Better:** lower · **Starting target:** < 15%
- **Data:** defect-tracker · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** STR-011
- **SDLC phase:** code · **Layer:** process · **Shift:** left
- **Bottleneck signal:** Code Quality Bottleneck: Devs write buggy first-drafts to hit aggressive sprint targets.
- **Usual root causes:** defects found late; rework without root cause; unclear requirements
- **Owner's matrix:** Defect-to-Rework Velocity Ratio — target < 15%; =(Time_Spent_On_Bug_Fixes / Total_Development_Time_In_Sprint) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### defect-recurrence

**Defect Re-incidence Index** — Do defects of the same root cause come back in production?

- **Formula:** =(Production_Bugs_Reopened_With_Identical_Stacktrace / Total_Resolved_Bugs)
- **Better:** lower · **Starting target:** 0% Repeat
- **Data:** defect-tracker · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** DEF-005
- **SDLC phase:** operations · **Layer:** functional · **Shift:** right
- **Bottleneck signal:** Process Failure: Engineers roll out live production patches without extending regression checks.
- **Usual root causes:** fixes without prevention; no regression guard; root cause not recorded
- **Owner's matrix:** Defect Re-incidence Index — target 0% Repeat; =(Production_Bugs_Reopened_With_Identical_Stacktrace / Total_Resolved_Bugs)
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

## Automation health

### pass-rate

**Pass rate** — Is the suite stable for this trigger?

- **Formula:** passed / executed cases per trigger
- **Better:** higher
- **Data:** run-history · **Keystone:** built — npm run trends; npm run kpis (#391)
- **Measures rules:** FUN-002
- **SDLC phase:** integration
- **Bottleneck signal:** Pass rate drops: the build is unstable; split product regressions from test and environment faults.
- **Usual root causes:** product regressions; flaky tests; environment outages
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring

### flaky-rate

**Flaky rate** — Can people trust a red build?

- **Formula:** cases that passed only on retry / executed cases, over recent runs
- **Better:** lower · **Starting target:** 2% or less
- **Data:** run-history · **Keystone:** built — npm run trends, npm run gate --max-flaky-rate; npm run kpis (#391)
- **Measures rules:** DAT-007, EXE-004
- **SDLC phase:** integration · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Flaky tests rise: trust in the suite falls and real failures are ignored.
- **Usual root causes:** time-based waits; shared state between tests; uncontrolled dependencies
- **Owner's matrix:** Flaky Test Index — target < 2%; =(Automated_Tests_Fluctuating_Status_Without_Code_Changes / Total_Test_Suite_Size) * 100
- **Sources:** Google Testing Blog, flaky tests; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### feedback-time

**Feedback time** — How quickly does a change get a verdict?

- **Formula:** duration from push to test verdict, per pipeline stage
- **Better:** lower · **Starting target:** commit stage 10 minutes or less
- **Data:** run-history · **Keystone:** built — npm run trends (run duration); npm run kpis (#391)
- **Measures rules:** AIG-008, EXE-003, LAY-009
- **SDLC phase:** integration · **Layer:** process · **Shift:** left
- **Bottleneck signal:** Feedback is slow: developers batch changes and defects are found late.
- **Usual root causes:** suite not parallelised or selected by impact; slow environments; heavy end-to-end layer
- **Owner's matrix:** CI Pipeline Execution Velocity — target < 15 Mins; =Timestamp_Of_Pipeline_Completion - Timestamp_Of_Code_Commit
- **Sources:** Continuous Delivery (Humble, Farley); DORA, Accelerate State of DevOps; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### quarantine-age

**Quarantine age** — Are quarantined tests fixed or deleted on time?

- **Formula:** days each @quarantine test has been excluded
- **Better:** lower · **Starting target:** 14 days or less
- **Data:** run-history · **Keystone:** built — npm run kpis, git history (#396)
- **Measures rules:** DEF-002, EXE-004
- **SDLC phase:** integration
- **Bottleneck signal:** Quarantined tests stay quarantined: coverage silently erodes.
- **Usual root causes:** no owner for quarantined tests; root cause not investigated; quarantine used as a bin
- **Sources:** Keystone AGENTS.md quarantine rule

### test-maintenance-ratio

**Test maintenance ratio** — Does automation cost more to keep than it returns?

- **Formula:** test changes that repair existing tests / all test changes
- **Better:** lower
- **Data:** ci · **Keystone:** built — npm run kpis, git history (#396)
- **Measures rules:** AUT-001, TQA-007
- **SDLC phase:** code
- **Bottleneck signal:** Most test changes are fixes to existing tests: the suite is brittle, not growing.
- **Usual root causes:** locators duplicated across tests; tests coupled to UI structure; no layered architecture
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — test automation

### build-failure-attribution

**Build Failure Attribution Ratio** — Which share of failed builds is caused by the product, the tests or the infrastructure?

- **Formula:** =Total_Pipeline_Failures_Due_To_Infra / Total_Pipeline_Failures_Due_To_Actual_Bugs
- **Better:** target · **Starting target:** Focus on Bugs
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** DEF-003
- **SDLC phase:** integration · **Layer:** process · **Shift:** left
- **Bottleneck signal:** Infrastructure Failure: Pipeline alerts cry wolf due to unstable runner environments.
- **Usual root causes:** infrastructure faults dominate; test faults dominate; failures not classified
- **Owner's matrix:** Build Failure Attribution Ratio — target Focus on Bugs; =Total_Pipeline_Failures_Due_To_Infra / Total_Pipeline_Failures_Due_To_Actual_Bugs
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### test-component-reuse

**Reusable Components vs. Created Scenarios** — Are new scenarios built from reusable steps rather than copied code?

- **Formula:** =Total_Unique_Test_Scenarios_Created / Total_Core_Modular_Reusable_Test_Steps
- **Better:** higher · **Starting target:** > 3.0x Multiplier
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** AUT-008
- **SDLC phase:** test · **Layer:** functional · **Shift:** left
- **Bottleneck signal:** Automation Efficiency: Low reuse multipliers signal QA hardcoding duplicate validation scripts.
- **Usual root causes:** no shared step or page library; copy-paste test code; unclear ownership of components
- **Owner's matrix:** Reusable Test Components vs. Created Scenarios Ratio — target > 3.0x Multiplier; =Total_Unique_Test_Scenarios_Created / Total_Core_Modular_Reusable_Test_Steps
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### environment-drift

**Environment Drift Coefficient** — How far do test environments differ from production configuration?

- **Formula:** Dynamic configuration audits comparing staging environmental values/DB schemas against Production.
- **Better:** lower · **Starting target:** Zero Drift
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** DAT-005
- **SDLC phase:** test · **Layer:** non-functional · **Shift:** left
- **Bottleneck signal:** Staging Parity Mirage: Automated test blocks run clean in Staging but fail during actual production drops.
- **Usual root causes:** manual configuration changes; environments not declared as code; version skew
- **Owner's matrix:** Environment Drift Coefficient — target Zero Drift; Dynamic configuration audits comparing staging environmental values/DB schemas against Production.
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Morris, Infrastructure as Code

### test-impact-savings

**Test impact selection savings** — How much execution does impact-based selection save without missing failures?

- **Formula:** 1 − tests run by impact selection / full suite size, with missed failures counted separately
- **Better:** higher · **Starting target:** above 50% saved, zero missed failures at gates
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** FUN-007
- **SDLC phase:** integration
- **Bottleneck signal:** Full suites run on every change: feedback is slow and compute is wasted; or selection misses failures and trust drops.
- **Usual root causes:** no change-to-test map; coverage data stale; selection not validated at gates
- **Sources:** Fowler, The Rise of Test Impact Analysis, martinfowler.com; Microsoft — Test Impact Analysis

## Delivery performance (DORA)

### deployment-frequency

**Deployment frequency** — How often does the team deliver value to production?

- **Formula:** production deployments per period
- **Better:** higher
- **Data:** ci · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** REP-010
- **SDLC phase:** release
- **Bottleneck signal:** Deployments are rare: batches are large and risky; the pipeline or approval process is the bottleneck.
- **Usual root causes:** manual approvals; long-running test stages; release trains
- **Sources:** DORA, Accelerate State of DevOps

### lead-time-for-changes

**Lead time for changes** — How long does a commit take to reach production?

- **Formula:** median time from commit to production deployment
- **Better:** lower
- **Data:** ci · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** REP-010
- **SDLC phase:** release
- **Bottleneck signal:** Changes wait long to reach production: find the slowest stage between commit and deploy.
- **Usual root causes:** review queues; slow CI; manual release steps
- **Sources:** DORA, Accelerate State of DevOps

### change-failure-rate

**Change failure rate** — How often does a change break production?

- **Formula:** deployments that need remediation / deployments
- **Better:** lower
- **Data:** ci · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** FUN-007, FUN-010, REP-010
- **SDLC phase:** release
- **Bottleneck signal:** Deployments fail often: regression scope or environments do not reflect the change.
- **Usual root causes:** impact analysis missing; config or data drift; insufficient canary or smoke
- **Sources:** DORA, Accelerate State of DevOps

### failed-deployment-recovery-time

**Failed deployment recovery time** — How quickly is a failed change recovered?

- **Formula:** median time from a failed deployment to recovery
- **Better:** lower
- **Data:** production · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** NFR-009, REP-010
- **SDLC phase:** operations · **Layer:** non-functional · **Shift:** right
- **Bottleneck signal:** Recovery is slow: detection, isolation or rollback is the bottleneck.
- **Usual root causes:** no automated rollback; poor observability; runbooks missing
- **Owner's matrix:** Mean Time to Resolution (MTTR) — target < 30 Mins; =Timestamp_Of_Successful_Hotfix_Deployment - Timestamp_Of_Alert_Trigger
- **Sources:** DORA, Accelerate State of DevOps; Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### deployment-rework-rate

**Deployment rework rate** — How much delivery is unplanned fixing?

- **Formula:** unplanned deployments made to fix production issues / deployments
- **Better:** lower
- **Data:** ci · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** REP-010
- **SDLC phase:** release
- **Bottleneck signal:** Unplanned fix deployments follow releases: defects escaped the release gate.
- **Usual root causes:** release gate too narrow; environments unlike production; late testing
- **Sources:** DORA, Accelerate State of DevOps

### pr-test-cycle-efficiency

**PRs vs. Test Cycles Efficiency** — How many test cycles does a pull request need before it merges?

- **Formula:** =Total_PRs_Merged / Total_Triggered_CI_Test_Runs
- **Better:** lower · **Starting target:** 1 Ratio
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** LAY-009
- **SDLC phase:** code · **Layer:** process · **Shift:** left
- **Bottleneck signal:** Process Friction: Devs overload CI queues by forcing multiple raw code pushes per single PR.
- **Usual root causes:** large pull requests; slow or flaky checks; tests written after review
- **Owner's matrix:** PRs vs. Test Cycles Efficiency — target 1 Ratio; =Total_PRs_Merged / Total_Triggered_CI_Test_Runs
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### toggle-age

**Configuration Toggle Age** — How long do feature toggles stay in the code after release?

- **Formula:** =Current_Date - Feature_Flag_Creation_Date
- **Better:** lower · **Starting target:** < 30 Days
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** SUS-004
- **SDLC phase:** release · **Layer:** process · **Shift:** right
- **Bottleneck signal:** Technical Debt: Obsolete feature flags linger in code branches, elevating background logic weight.
- **Usual root causes:** no toggle removal policy; toggles used as permanent config; no owner
- **Owner's matrix:** Configuration Toggle Age Profiler — target < 30 Days; =Current_Date - Feature_Flag_Creation_Date
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Hodgson, Feature Toggles, martinfowler.com

### canary-rollback-rate

**Canary Automated Rollback Rate** — How many canary releases are rolled back automatically?

- **Formula:** =(Aborted_Progressive_Deployments_Via_Log_Triggers / Total_Production_Deployments) * 100
- **Better:** lower · **Starting target:** < 1%
- **Data:** production · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** FUN-001
- **SDLC phase:** release · **Layer:** functional · **Shift:** right
- **Bottleneck signal:** Deployment Instability: Newly compiled system packages terminate user context upon cluster landing.
- **Usual root causes:** regressions that pre-production tests missed; noisy canary metrics; config differences
- **Owner's matrix:** Canary Automated Rollback Rate — target < 1%; =(Aborted_Progressive_Deployments_Via_Log_Triggers / Total_Production_Deployments) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Google SRE Workbook — Canarying Releases

### first-time-gate-pass-rate

**First-time gate pass rate** — How often does a release candidate pass its quality gate at the first attempt?

- **Formula:** candidates passing the gate on first run / candidates evaluated
- **Better:** higher · **Starting target:** above 80%
- **Data:** ci · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** REP-004
- **SDLC phase:** release
- **Bottleneck signal:** Candidates fail the gate repeatedly: quality is being tested in late instead of built in.
- **Usual root causes:** late testing; unstable environments; gate criteria not known upstream
- **Sources:** Accelerate (Forsgren, Humble & Kim) — continuous delivery capabilities

## Operations and reliability

### slo-attainment

**SLO attainment** — Is the service as reliable as users were promised?

- **Formula:** SLO windows met / SLO windows, with error budget remaining
- **Better:** higher · **Starting target:** error budget not exhausted
- **Data:** production · **Keystone:** built — npm run kpis, @monitor runs (#396)
- **Measures rules:** STR-005
- **SDLC phase:** operations
- **Bottleneck signal:** SLOs missed: users feel the quality gap; look at which journey burns the budget.
- **Usual root causes:** capacity; dependency failures; regressions in latency or errors
- **Sources:** Google SRE, service level objectives

### mean-time-to-detect

**Mean time to detect** — Do monitors find production failures before users do?

- **Formula:** mean time from failure start to detection
- **Better:** lower
- **Data:** production · **Keystone:** built — npm run kpis, @monitor runs (#396)
- **Measures rules:** STR-005
- **SDLC phase:** operations
- **Bottleneck signal:** Problems are found late: monitoring or synthetic checks do not cover the failing path.
- **Usual root causes:** alert gaps; no synthetic journeys; noisy alerts ignored
- **Sources:** Google SRE, monitoring

### customer-reported-defects

**Customer-reported share** — Who finds production problems first?

- **Formula:** production defects first reported by customers / production defects
- **Better:** lower
- **Data:** defect-tracker · **Keystone:** built — npm run kpis, defects.json reportedBy (#396)
- **Measures rules:** LAY-008
- **SDLC phase:** operations
- **Bottleneck signal:** Customers find defects first: acceptance does not reflect real use.
- **Usual root causes:** acceptance without users; missing exploratory testing; real data shapes untested
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics

### chaos-resilience-pass-rate

**Chaos Engineering Resilience Pass Rate** — Does the system keep its steady state when faults are injected?

- **Formula:** Capability score of services gracefully degrading or caching components when an infrastructure dependency fails.
- **Better:** higher · **Starting target:** 100%
- **Data:** run-history · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** NFR-005
- **SDLC phase:** test · **Layer:** non-functional · **Shift:** left
- **Bottleneck signal:** Cascading System Outage: A single minor third-party microservice downtime drops the entire workspace UI.
- **Usual root causes:** missing timeouts and retries; single points of failure; untested fallbacks
- **Owner's matrix:** Chaos Engineering Resilience Pass Rate — target 100%; Capability score of services gracefully degrading or caching components when an infrastructure dependency fails.
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Principles of Chaos Engineering; Basiri et al., Chaos Engineering, IEEE Software 2016

### synthetic-vs-real-outage-gap

**Synthetic vs. Real-User Outage Gap** — Do synthetic checks catch outages before real users do?

- **Formula:** =Timestamp_Of_Automated_Synthetic_Alert - Timestamp_Of_Real_User_Error_Spike
- **Better:** lower · **Starting target:** 0 Mins
- **Data:** production · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** STR-005
- **SDLC phase:** operations · **Layer:** functional · **Shift:** right
- **Bottleneck signal:** Monitoring Blindspot: Synthetic cron tasks process obsolete click configurations.
- **Usual root causes:** synthetic journeys miss real paths; checks too infrequent; alerts not routed
- **Owner's matrix:** Synthetic vs. Real-User Outage Gap — target 0 Mins; =Timestamp_Of_Automated_Synthetic_Alert - Timestamp_Of_Real_User_Error_Spike
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18)

### crash-free-sessions

**Crash-Free User Sessions Rate** — What share of user sessions end without a crash?

- **Formula:** =((Total_Active_User_Sessions - Sessions_With_Fatal_Exceptions) / Total_Sessions) * 100
- **Better:** higher · **Starting target:** > 99.9%
- **Data:** production · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** FUN-005
- **SDLC phase:** operations · **Layer:** non-functional · **Shift:** right
- **Bottleneck signal:** Live Production Emergency: Active accounts drop out due to unhandled core exceptions.
- **Usual root causes:** unhandled errors on real devices; memory pressure; untested OS versions
- **Owner's matrix:** Crash-Free User Sessions Rate — target > 99.9%; =((Total_Active_User_Sessions - Sessions_With_Fatal_Exceptions) / Total_Sessions) * 100
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Firebase Crashlytics — crash-free statistics

### mean-time-to-isolate

**Mean Time to Isolate (MTTI)** — How long does it take to find the failing component once a problem is detected?

- **Formula:** =Timestamp_Of_Root_Cause_Isolation - Timestamp_Of_Alert_Trigger
- **Better:** lower · **Starting target:** < 5 Mins
- **Data:** production · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** NFR-009
- **SDLC phase:** operations · **Layer:** non-functional · **Shift:** right
- **Bottleneck signal:** Observability Deficit: Distributed infrastructure traces are decoupled, stalling root analysis.
- **Usual root causes:** missing tracing; unclear ownership; noisy dashboards
- **Owner's matrix:** Mean Time to Isolate (MTTI) — target < 5 Mins; =Timestamp_Of_Root_Cause_Isolation - Timestamp_Of_Alert_Trigger
- **Sources:** Owner's E2E Ultimate Quality Diagnostic Matrix (2026-10-18); Majors, Fong-Jones & Miranda, Observability Engineering

### error-budget-burn-rate

**Error budget burn rate** — How fast is the service consuming its error budget?

- **Formula:** observed error rate / error rate the SLO allows, over the alert window
- **Better:** lower · **Starting target:** below 1 over the SLO window; page above 14.4 over 1 h
- **Data:** production · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** STR-005
- **SDLC phase:** operations
- **Bottleneck signal:** Budget burns fast: reliability work must take priority over features until it recovers.
- **Usual root causes:** recent risky releases; dependency failures; capacity limits
- **Sources:** Google SRE Workbook — Alerting on SLOs

### observability-coverage

**Observability coverage** — Do critical journeys emit the traces, metrics and logs needed to isolate a failure?

- **Formula:** critical journeys with traces, metrics and structured logs end to end / critical journeys
- **Better:** higher · **Starting target:** 100% of critical journeys
- **Data:** production · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** NFR-009
- **SDLC phase:** operations
- **Bottleneck signal:** Failures cannot be isolated: time to isolate and recover grows.
- **Usual root causes:** services not instrumented; trace context not propagated; logs without correlation ids
- **Sources:** Majors, Fong-Jones & Miranda, Observability Engineering; OpenTelemetry specification

### mean-time-between-failures

**Mean time between failures** — How long does the service run between user-visible failures?

- **Formula:** total operating time / number of user-visible failures
- **Better:** higher · **Starting target:** trending up release over release
- **Data:** production · **Keystone:** planned — #656 computes it; until then the engagement reports it
- **Measures rules:** NFR-005
- **SDLC phase:** operations
- **Bottleneck signal:** Failures come more often: reliability is regressing; look at recent changes and dependencies.
- **Usual root causes:** regressions; capacity; fragile dependencies
- **Sources:** IEEE Std 1633 — software reliability; ITIL 4 — availability management

## Cost and effort

### cost-of-quality

**Cost of quality** — Is testing paying for itself?

- **Formula:** (prevention + appraisal) costs against (internal + external failure) costs
- **Better:** target · **Starting target:** failure costs falling faster than appraisal costs rise
- **Data:** engagement · **Keystone:** reported — engagement reports prevention, appraisal and failure costs
- **Measures rules:** REP-008
- **SDLC phase:** governance
- **Bottleneck signal:** Failure costs dominate prevention: money is spent on rework instead of prevention.
- **Usual root causes:** late defect discovery; no prevention investment; manual repetition
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — business value of testing

### test-effort-variance

**Test effort variance** — Are test estimates trustworthy?

- **Formula:** (actual effort − estimated effort) / estimated effort
- **Better:** target · **Starting target:** within ±15%
- **Data:** engagement · **Keystone:** built — npm run kpis, plan estimation actuals (#396)
- **Measures rules:** DEL-006
- **SDLC phase:** governance
- **Bottleneck signal:** Estimates miss: the plan is not calibrated; risk to dates and scope.
- **Usual root causes:** no historical calibration; scope changes; environment delays
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — estimation

### ci-compute-usage

**CI compute usage** — Is test execution within its compute budget?

- **Formula:** CI minutes and storage per run against the budget
- **Better:** lower · **Starting target:** within budget
- **Data:** run-history · **Keystone:** built — usage budgets in the run summary (#350)
- **Measures rules:** SUS-003
- **SDLC phase:** governance
- **Bottleneck signal:** Compute grows faster than value: suites run more than they need to.
- **Usual root causes:** no impact-based selection; duplicated runs; no artefact pruning
- **Sources:** Keystone docs/sustainability.md
