# QA KPI catalogue

Generated from `catalogue/kpis.json` by `npm run rules:doc`; edit the JSON, not this file. 37 KPIs in 8 families; Keystone computes 33, 3 need figures the engagement reports, 1 planned on the card named.

Each KPI answers one question and measures at least one rule ([rule base](rules.md)). Engagements pick a balanced set (REP-009) in the profile plan, set targets and owners, and review them at every release. Targets are starting points to tune per client.

`npm run kpis -- --client <name>` (`npx keystone kpis`) computes the built KPIs from run results, suite and `@monitor` run history, deployment events, defect records (`defects.json`, [defect records](defects.md)), the profile plan and git, plus imported lcov (`--lcov --base`) and Stryker (`--mutation`) reports, and writes `reports/kpis.md` beside each target. Pipelines record deployments for the DORA keys with `npm run deploy -- --client <c> --env production --status success|failed|restored [--kind fix]` (`npx keystone deploy`).

## Product quality

### escaped-defects

**Escaped defects** — How many defects reach users, and how severe are they?

- **Formula:** defects found in production per release, by severity
- **Better:** lower · **Starting target:** no critical; high trending down
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-008, FUN-008, REP-004, TQA-008
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics; ISO/IEC 25023

### defect-density

**Defect density** — Which components need more testing or redesign?

- **Formula:** confirmed defects / size (KLOC, function points or delivered stories), per component
- **Better:** lower
- **Data:** defect-tracker · **Keystone:** reported — engagement reports size (KLOC, function points or stories) per component
- **Measures rules:** REP-007, STR-007
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics; Software Testing Foundations (Spillner, Linz, Schaefer) — testing principles (defect clustering); ISO/IEC 25023

### open-defects-by-severity

**Open defects by severity** — Is the release candidate fit to ship?

- **Formula:** open confirmed defects at the release candidate, by severity
- **Better:** lower · **Starting target:** no critical or high without an accepted risk
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-007, STR-008
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — exit criteria

### a11y-violations

**Accessibility violations** — Can every user complete the key journeys?

- **Formula:** WCAG A and AA violations per journey, by impact
- **Better:** lower · **Starting target:** no serious or critical
- **Data:** run-history · **Keystone:** planned — #28
- **Measures rules:** NFR-002
- **Sources:** WCAG 2.2; Advanced Software Testing Vol. 1, Test Analyst (Black) — accessibility

### security-findings

**Open security findings** — Is the attack surface under control?

- **Formula:** open vulnerabilities by severity and age
- **Better:** lower · **Starting target:** no high or critical at release
- **Data:** run-history · **Keystone:** built — npm run gate (high findings block); npm run kpis (#396)
- **Measures rules:** NFR-003, SEC-006
- **Sources:** OWASP Top 10; PCI DSS v4.0 req. 6 and 11; Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — security

### perf-budget-compliance

**Performance budget compliance** — Do journeys stay within their agreed response budgets?

- **Formula:** measured journeys within their p95 or Web Vitals budget / measured journeys
- **Better:** higher · **Starting target:** 100%
- **Data:** run-history · **Keystone:** built — perf module budgets in the run summary
- **Measures rules:** NFR-001, NFR-008, NFR-012, NFR-013
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — performance efficiency; Google Web Vitals

## Coverage and progress

### requirement-coverage

**Requirement coverage** — Which requirements are verified, failing or untested?

- **Formula:** requirements with a passing tagged test / requirements in scope
- **Better:** higher · **Starting target:** 100% of must requirements
- **Data:** run-history · **Keystone:** built — traceability matrix (#104), npm run gate; npm run kpis (#391)
- **Measures rules:** REQ-005, REQ-009, STR-016, STR-017
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring; ISO/IEC/IEEE 29119-3

### risk-coverage

**Risk coverage** — How much of the product risk has been mitigated by passing tests?

- **Formula:** sum of risk scores whose mitigation tests passed / total risk score
- **Better:** higher · **Starting target:** 100% of high risks
- **Data:** profile · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** REP-006, STR-001
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — risk-based testing; Advanced Software Testing Vol. 1, Test Analyst (Black) — risk-based testing

### test-execution-progress

**Test execution progress** — Will testing finish against its exit criteria on time?

- **Formula:** executed / planned and passed / planned cases per cycle
- **Better:** higher
- **Data:** run-history · **Keystone:** built — npm run kpis (#396)
- **Measures rules:** STR-008
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring and control

### automation-coverage

**Regression automation coverage** — How much of the regression risk is checked on every change?

- **Formula:** automated regression cases / regression cases in scope, weighted by risk
- **Better:** higher
- **Data:** run-history · **Keystone:** reported — engagement reports the regression cases in scope, manual ones included
- **Measures rules:** AUT-009
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — test automation

### changed-code-coverage

**Changed-code coverage** — Is new or changed code exercised by tests before it merges?

- **Formula:** changed decisions (branches) exercised by tests / changed decisions
- **Better:** higher · **Starting target:** 80% decision coverage, raised by risk
- **Data:** ci · **Keystone:** built — npm run kpis --lcov --base (#396)
- **Measures rules:** LAY-006, LAY-010
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — structure-based testing; Software Testing Foundations (Spillner, Linz, Schaefer) — white-box techniques

### platform-coverage

**Platform coverage** — Are the declared supported platforms actually tested?

- **Formula:** declared platforms with a passing run / declared platforms
- **Better:** higher · **Starting target:** 100%
- **Data:** profile · **Keystone:** built — npm run kpis (#396)
- **Measures rules:** NFR-010
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — portability

## Test effectiveness

### defect-detection-percentage

**Defect detection percentage (DDP)** — How good is testing at finding defects before users do?

- **Formula:** defects found before release / (found before + found in production within 90 days)
- **Better:** higher · **Starting target:** 90% or better, tuned by risk
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-008, REP-009
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics

### phase-containment

**Phase containment** — Where do defects leak from the phase that introduced them?

- **Formula:** defects found in the phase they were introduced / defects introduced in that phase
- **Better:** higher
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-008, REQ-006, STR-018
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect management; IEEE 1044

### review-effectiveness

**Review effectiveness** — Do reviews find defects early enough to pay for themselves?

- **Formula:** defects found by reviews / defects found before release
- **Better:** higher
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** AIG-007, REQ-006
- **Sources:** ISO/IEC 20246; Software Testing Foundations (Spillner, Linz, Schaefer) — reviews

### defect-rejection-rate

**Defect rejection rate** — Are defect reports accurate and reproducible?

- **Formula:** reports rejected as not a defect or duplicate / all reports
- **Better:** lower · **Starting target:** 10% or less
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-004
- **Sources:** Advanced Software Testing Vol. 1, Test Analyst (Black) — defect management

### mutation-score

**Mutation score** — Would the tests notice if critical logic were wrong?

- **Formula:** killed mutants / viable mutants, on critical components
- **Better:** higher
- **Data:** ci · **Keystone:** built — npm run kpis --mutation, Stryker report (#396)
- **Measures rules:** TQA-001, TQA-009
- **Sources:** Jia and Harman, mutation testing survey (2011)

## Defect flow

### defect-find-fix-trend

**Defect find and fix trend** — Is the product converging towards release quality?

- **Formula:** new versus closed defects per period, by severity
- **Better:** target · **Starting target:** closure at or above arrival in the final cycles
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** STR-008
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring and control

### defect-age

**Defect age** — Are important defects fixed quickly enough?

- **Formula:** mean days open, by severity
- **Better:** lower
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** DEF-006
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics

### defect-reopen-rate

**Defect reopen rate** — Do fixes stick?

- **Formula:** defects reopened after confirmation / defects closed
- **Better:** lower · **Starting target:** 5% or less
- **Data:** defect-tracker · **Keystone:** built — npm run kpis (#391)
- **Measures rules:** FUN-006
- **Sources:** Advanced Software Testing Vol. 1, Test Analyst (Black) — defect management

### failure-cause-mix

**Failure cause mix** — How much triage time goes on failures that are not product defects?

- **Formula:** failures by cause (product, test, environment, data) / all failures
- **Better:** lower · **Starting target:** non-product causes trending down
- **Data:** run-history · **Keystone:** built — npm run failures (#344)
- **Measures rules:** DEF-003
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect management

## Automation health

### pass-rate

**Pass rate** — Is the suite stable for this trigger?

- **Formula:** passed / executed cases per trigger
- **Better:** higher
- **Data:** run-history · **Keystone:** built — npm run trends; npm run kpis (#391)
- **Measures rules:** FUN-002
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — test monitoring

### flaky-rate

**Flaky rate** — Can people trust a red build?

- **Formula:** cases that passed only on retry / executed cases, over recent runs
- **Better:** lower · **Starting target:** 2% or less
- **Data:** run-history · **Keystone:** built — npm run trends, npm run gate --max-flaky-rate; npm run kpis (#391)
- **Measures rules:** DAT-007, EXE-004
- **Sources:** Google Testing Blog, flaky tests

### feedback-time

**Feedback time** — How quickly does a change get a verdict?

- **Formula:** duration from push to test verdict, per pipeline stage
- **Better:** lower · **Starting target:** commit stage 10 minutes or less
- **Data:** run-history · **Keystone:** built — npm run trends (run duration); npm run kpis (#391)
- **Measures rules:** AIG-008, EXE-003, LAY-009
- **Sources:** Continuous Delivery (Humble, Farley); DORA, Accelerate State of DevOps

### quarantine-age

**Quarantine age** — Are quarantined tests fixed or deleted on time?

- **Formula:** days each @quarantine test has been excluded
- **Better:** lower · **Starting target:** 14 days or less
- **Data:** run-history · **Keystone:** built — npm run kpis, git history (#396)
- **Measures rules:** DEF-002, EXE-004
- **Sources:** Keystone AGENTS.md quarantine rule

### test-maintenance-ratio

**Test maintenance ratio** — Does automation cost more to keep than it returns?

- **Formula:** test changes that repair existing tests / all test changes
- **Better:** lower
- **Data:** ci · **Keystone:** built — npm run kpis, git history (#396)
- **Measures rules:** AUT-001, TQA-007
- **Sources:** Advanced Software Testing Vol. 3, Technical Test Analyst (Black, Mitchell) — test automation

## Delivery performance (DORA)

### deployment-frequency

**Deployment frequency** — How often does the team deliver value to production?

- **Formula:** production deployments per period
- **Better:** higher
- **Data:** ci · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** REP-010
- **Sources:** DORA, Accelerate State of DevOps

### lead-time-for-changes

**Lead time for changes** — How long does a commit take to reach production?

- **Formula:** median time from commit to production deployment
- **Better:** lower
- **Data:** ci · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** REP-010
- **Sources:** DORA, Accelerate State of DevOps

### change-failure-rate

**Change failure rate** — How often does a change break production?

- **Formula:** deployments that need remediation / deployments
- **Better:** lower
- **Data:** ci · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** FUN-007, FUN-010, REP-010
- **Sources:** DORA, Accelerate State of DevOps

### failed-deployment-recovery-time

**Failed deployment recovery time** — How quickly is a failed change recovered?

- **Formula:** median time from a failed deployment to recovery
- **Better:** lower
- **Data:** production · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** NFR-009, REP-010
- **Sources:** DORA, Accelerate State of DevOps

### deployment-rework-rate

**Deployment rework rate** — How much delivery is unplanned fixing?

- **Formula:** unplanned deployments made to fix production issues / deployments
- **Better:** lower
- **Data:** ci · **Keystone:** built — npm run deploy + npm run kpis (#396)
- **Measures rules:** REP-010
- **Sources:** DORA, Accelerate State of DevOps

## Operations and reliability

### slo-attainment

**SLO attainment** — Is the service as reliable as users were promised?

- **Formula:** SLO windows met / SLO windows, with error budget remaining
- **Better:** higher · **Starting target:** error budget not exhausted
- **Data:** production · **Keystone:** built — npm run kpis, @monitor runs (#396)
- **Measures rules:** STR-005
- **Sources:** Google SRE, service level objectives

### mean-time-to-detect

**Mean time to detect** — Do monitors find production failures before users do?

- **Formula:** mean time from failure start to detection
- **Better:** lower
- **Data:** production · **Keystone:** built — npm run kpis, @monitor runs (#396)
- **Measures rules:** STR-005
- **Sources:** Google SRE, monitoring

### customer-reported-defects

**Customer-reported share** — Who finds production problems first?

- **Formula:** production defects first reported by customers / production defects
- **Better:** lower
- **Data:** defect-tracker · **Keystone:** built — npm run kpis, defects.json reportedBy (#396)
- **Measures rules:** LAY-008
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — defect metrics

## Cost and effort

### cost-of-quality

**Cost of quality** — Is testing paying for itself?

- **Formula:** (prevention + appraisal) costs against (internal + external failure) costs
- **Better:** target · **Starting target:** failure costs falling faster than appraisal costs rise
- **Data:** engagement · **Keystone:** reported — engagement reports prevention, appraisal and failure costs
- **Measures rules:** REP-008
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — business value of testing

### test-effort-variance

**Test effort variance** — Are test estimates trustworthy?

- **Formula:** (actual effort − estimated effort) / estimated effort
- **Better:** target · **Starting target:** within ±15%
- **Data:** engagement · **Keystone:** built — npm run kpis, plan estimation actuals (#396)
- **Measures rules:** DEL-006
- **Sources:** Advanced Software Testing Vol. 2, Test Manager (Black) — estimation

### ci-compute-usage

**CI compute usage** — Is test execution within its compute budget?

- **Formula:** CI minutes and storage per run against the budget
- **Better:** lower · **Starting target:** within budget
- **Data:** run-history · **Keystone:** built — usage budgets in the run summary (#350)
- **Measures rules:** SUS-003
- **Sources:** Keystone docs/sustainability.md
