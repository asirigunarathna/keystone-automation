# 5 · QAOps: quality as an operation

QAOps puts QA inside delivery and operations: quality engineers work with developers and operations from planning to production, every change is tested continuously in the pipeline behind quality gates, and production signals flow back into testing. Keystone is a QAOps engine: every generated framework runs this loop, with the tools the client already has. Sources: [testRigor](https://testrigor.com/blog/qaops-framework-and-best-practices-to-know-about/), [QAble](https://www.qable.io/blog/what-is-qaops), [TestGrid](https://testgrid.io/blog/qaops/), [GeeksforGeeks](https://www.geeksforgeeks.org/software-engineering/what-is-qaops/), [TestMu AI](https://www.testmuai.com/blog/guide-to-implement-qaops-framework/), [Testsigma](https://testsigma.com/blog/what-is-qaops/), [Saksoft](https://www.saksoft.com/qa-ops/).

![The QAOps loop in Keystone](../../../docs/product/diagrams/qaops.svg)

## The loop: trigger, execute, report — and learn

Every source names the same three stages; Keystone adds the fourth, so each cycle makes the next one better.

| Stage       | What good looks like (sources)                                                                                                                                                                             | Keystone                                                                                                                                                              |          Status           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-----------------------: |
| **Trigger** | A commit, pull request, deployment or schedule starts the right tests; impacted modules identified; environments provisioned as code; build verification (smoke) first                                     | Run policy per trigger (pre-push, pr, pre-stage, stage, main, nightly, deploy); changed-file runs; deploy triggers from client pipelines; `sut up` from compose       | ✓ · impact selection #515 |
| **Execute** | Parallel runs across browsers and devices; unit, integration, API, functional, performance, scalability, security, regression; exploratory and geolocation testing; virtual services and managed test data | Parallel workers and device clouds; every QA/QE branch with the client's tools ([capabilities](capabilities.md)); network control and fault injection; data factories |  ✓ · parity cards M8–M10  |
| **Report**  | Summary and detail, root cause, history kept, alerts for critical failures, dashboards shared by QA, Dev and Ops; defects linked to stories with severity and priority                                     | `summary.md`, failure triage and known failures, defect bundles, notifiers, test management, trackers, trends, KPIs, release gate GO/CONDITIONAL/NO-GO                |  ✓ · defect tracing #485  |
| **Learn**   | Predictive analytics for quality risk; feedback from production; continuous improvement                                                                                                                    | Evidence center: history, KPIs, before-and-after Keystone, forecasts ([capabilities](capabilities.md#evidence-center)); knowledge intake updates rules and catalogue  |       ○ #530, #531        |

## Practices and how Keystone runs them

| QAOps practice                                                                                         | Keystone                                                                                         | Status | Cards            |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | :----: | ---------------- |
| Continuous testing with quality gates in CI/CD                                                         | Shared gates in the client's CI; local-first heavy runs; release gate with reasons               |   ✓    | —                |
| Shift-left: TDD, BDD, static analysis, API and security tests early                                    | Story testability rules, design check, API layers from specs, developer-test import              |   ◐    | #505, #202       |
| Shift-right: production monitoring, A/B and canary, observability                                      | Deploy-triggered checks; traffic replay, monitors, canary judgement planned                      |   ◐    | #520, #203       |
| Environments, frameworks and data as code (Docker, Kubernetes, IaC), ephemeral environments per change | Compose-defined systems under test, runner image, environment drift check                        |   ◐    | #204             |
| Selective automation: high-value, high-risk, repetitive first                                          | Risk and technique rules choose packs; the plan says what not to automate                        |   ✓    | —                |
| Map tests to features; run only what a change affects; full regression on release branches and nightly | Run policy, tags, changed-file runs; change impact with explanations                             |   ◐    | #515             |
| Standard reporting and run history (JUnit XML, dashboards)                                             | One results model from every tool; history across runs; trends                                   |   ✓    | —                |
| DevSecOps: SAST, DAST, dependency scanning, container scanning, secret detection, penetration testing  | ZAP in pipelines, authorization and injection tests; full findings model planned                 |   ◐    | #503             |
| Flaky-test reduction: synchronisation, isolated data, stable selectors                                 | Quarantine with expiry, flaky detector, locator rules, healing proposals                         |   ✓    | —                |
| Service virtualization and test data management                                                        | Network stubbing and faults; virtualization tools and data tools planned                         |   ◐    | #506             |
| Defect tracking linked to stories, with severity and priority                                          | Trackers read stories and file defects; defects traced both ways                                 |   ◐    | #488, #485       |
| Exploratory and geolocation testing                                                                    | Exploratory charters from the rule base; locale and location matrix planned                      |   ◐    | #114, #532       |
| AI self-healing and predictive analytics                                                               | Supervised healing proposals; forecasts from the evidence center; predictive selection as opt-in |   ◐    | #518, #530, #515 |
| Shared metrics across QA, Dev and Ops at set intervals                                                 | KPI catalogue (DORA, flakiness, coverage, defect leakage, mean time to detect and resolve)       |   ✓    | —                |

## Roles (who does what)

| Role                         | In QAOps (sources)                                                     | Keystone gives them                                             |
| ---------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------- |
| Developers                   | Write tests for their features; think like testers                     | Pre-push runs, scaffolds, coding agents with reviewed drafts    |
| QA engineers, test architect | Build automation, design the pipeline, decide suites, sign off release | Generated framework, rule engine, design check, release gate    |
| Operations                   | Deploy, sign off, monitor after release                                | Deploy triggers, post-deploy verification, monitoring links     |
| Product and quality leads    | Take part in planning and requirements                                 | Story testability rules, traceability, coverage per requirement |
| Sponsors                     | Approve and fund the framework                                         | Assessment, evidence center, ROI and release-risk views         |

## Metrics QAOps teams track

Pass and fail rates, defect density, test and automation coverage, test execution time, pipeline health, test stability, defect leakage, time to detect and resolve, deployment frequency, change failure rate, API failures and latency, crash reports, infrastructure efficiency. Keystone's KPI catalogue already computes most of them from runs and records; execution cost and infrastructure efficiency arrive with the evidence center (#530).

## Adoption roadmap and the challenges it meets

| Step (QAble roadmap)                  | Keystone                                                  | Challenge it answers (sources)                    |
| ------------------------------------- | --------------------------------------------------------- | ------------------------------------------------- |
| 1 Assess current QA and set strategy  | Assess (#489): as-is, to-be, route                        | Cultural resistance: decisions on evidence        |
| 2 Select tools, set up infrastructure | Guided CLI keeps the client's tools; compose environments | Tooling complexity; environment drift             |
| 3 Train QA and DevOps teams           | Enablement, onboarding kit, agents                        | Skills gap                                        |
| 4 Pilot on a non-critical product     | One domain or product first in the portfolio              | Proof before scale                                |
| 5 Scale and monitor metrics           | Portfolio, run policy, evidence center trends             | Pipeline delays, flaky tests, infrastructure cost |
