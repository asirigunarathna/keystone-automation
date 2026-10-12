# Market and domain intelligence

2026-10-12 · tool health checked 2026-10-12 for 119 open-source tools (active 106, stale 8, slowing 3, archived 2) · 40 signals (0 recorded, 8 knowledge sources)

## Ranked gap proposals against the SRS

Score = evidence (confidence of the signals: high 3, medium 2, low 1) + 2 × distinct sources + 1 when the plan does not yet schedule it. A proposal, not a decision: the owner accepts it into the plan.

| Rank | SRS   | Requirement                                                                                | Status  | In plan | Signals | Sources | Score |
| ---- | ----- | ------------------------------------------------------------------------------------------ | ------- | ------- | ------- | ------- | ----- |
| 1    | TPE-3 | Web tools at parity P3: Cypress, Selenium (Java, C#, Python, JavaScript), WebdriverIO besi | Partial | yes     | 10      | 4       | 25    |
| 2    | AGT-3 | Adapters for agentic QA tools (Playwright test agents, Tosca, mabl, KaneAI, testRigor) und | Missing | yes     | 5       | 4       | 17    |
| 3    | TPE-4 | Performance tools at parity P3: JMeter, Gatling, Locust, Artillery beside k6, with commerc | Partial | yes     | 3       | 3       | 9     |
| 4    | OPS-6 | Synthetic monitoring: @monitor journeys run on a schedule or export to Checkly, New Relic, | Partial | no      | 2       | 2       | 8     |
| 5    | TPE-5 | Commercial tools driven through their CLI or API on the client's licence (NeoLoad, LoadRun | Missing | yes     | 2       | 1       | 6     |
| 6    | OPS-5 | Observability: runs and deployments as events in the client's platform; each failing test  | Missing | no      | 1       | 1       | 5     |

## Domain terms no requirement covers

- bidirectional traceability — 1 source(s), score 3
- executable verification — 1 source(s), score 3
- specification conformance — 1 source(s), score 3

## Tool health flags

- AT&T Video Optimizer: stale, last push 2025-09-22 https://github.com/attdevsupport/VideoOptimizer
- clinic.js: stale, last push 2024-09-19 https://github.com/clinicjs/node-clinic
- Deepchecks: slowing, last push 2025-12-28 https://github.com/deepchecks/deepchecks
- EvoSuite: stale, last push 2025-02-14 https://github.com/EvoSuite/evosuite
- GoReplay: slowing, last push 2026-01-27 https://github.com/probelabs/goreplay
- Lost Pixel: archived, last push 2026-04-22 https://github.com/lost-pixel/lost-pixel
- PBI Inspector: stale, last push 2024-07-14 https://github.com/NatVanG/PBI-Inspector
- Ragas: slowing, last push 2026-02-24 https://github.com/vibrantlabsai/ragas
- Spring Cloud Contract: archived, last push 2026-07-06 https://github.com/spring-attic/spring-cloud-contract
- Tabular Editor Best Practice Analyzer: stale, last push 2024-07-29 https://github.com/TabularEditor/BestPracticeRules
- Tracetest: stale, last push 2025-06-03 https://github.com/kubeshop/tracetest
- WebPageTest: stale, last push 2025-09-19 https://github.com/catchpoint/WebPageTest
- WinAppDriver: stale, last push 2025-04-14 https://github.com/microsoft/WinAppDriver

Every repository mapping matches its tool.

## Signals

- [high] AT&T Video Optimizer is stale (last push 2025-09-22) — https://github.com/attdevsupport/VideoOptimizer
- [high] clinic.js is stale (last push 2024-09-19) — https://github.com/clinicjs/node-clinic
- [high] EvoSuite is stale (last push 2025-02-14) — https://github.com/EvoSuite/evosuite
- [high] Lost Pixel is archived (last push 2026-04-22, archived) — https://github.com/lost-pixel/lost-pixel
- [high] PBI Inspector is stale (last push 2024-07-14) — https://github.com/NatVanG/PBI-Inspector
- [high] Spring Cloud Contract is archived (last push 2026-07-06, archived) — https://github.com/spring-attic/spring-cloud-contract
- [high] Tabular Editor Best Practice Analyzer is stale (last push 2024-07-29) — https://github.com/TabularEditor/BestPracticeRules
- [high] Tracetest is stale (last push 2025-06-03) — https://github.com/kubeshop/tracetest
- [high] WebPageTest is stale (last push 2025-09-19) — https://github.com/catchpoint/WebPageTest
- [high] WinAppDriver is stale (last push 2025-04-14) — https://github.com/microsoft/WinAppDriver
- [low] Trace.Space (Requirements traceability and verification) named 2× in "External review: requirements-to-implementation verification" — knowledge/inbox/2026-10-11-review-requirements-verification.md
- [medium] testRigor (Web UI) named 14× in "QAOps: Framework and Best Practices to Know About - testRigor AI-Based Automated Testing Tool" — https://testrigor.com/blog/qaops-framework-and-best-practices-to-know-about/ (TPE-5, AGT-3)
- [medium] testRigor (Agentic authoring and healing) named 14× in "QAOps: Framework and Best Practices to Know About - testRigor AI-Based Automated Testing Tool" — https://testrigor.com/blog/qaops-framework-and-best-practices-to-know-about/ (TPE-5, AGT-3)
- [medium] Selenium (Web UI) named 3× in "QAOps: Framework and Best Practices to Know About - testRigor AI-Based Automated Testing Tool" — https://testrigor.com/blog/qaops-framework-and-best-practices-to-know-about/ (TPE-3)
- [low] Appium (Mobile native and hybrid) named 1× in "QAOps: Framework and Best Practices to Know About - testRigor AI-Based Automated Testing Tool" — https://testrigor.com/blog/qaops-framework-and-best-practices-to-know-about/
- [low] Cypress (Web UI) named 1× in "QAOps: Framework and Best Practices to Know About - testRigor AI-Based Automated Testing Tool" — https://testrigor.com/blog/qaops-framework-and-best-practices-to-know-about/ (TPE-3)
- [low] JMeter (Performance and load) named 1× in "QAOps: Framework and Best Practices to Know About - testRigor AI-Based Automated Testing Tool" — https://testrigor.com/blog/qaops-framework-and-best-practices-to-know-about/ (TPE-4)
- [medium] Selenium (Web UI) named 4× in "What is QAOps? Complete Guide for QA Teams" — https://www.qable.io/blog/what-is-qaops (TPE-3)
- [medium] Playwright (Web UI) named 3× in "What is QAOps? Complete Guide for QA Teams" — https://www.qable.io/blog/what-is-qaops (TPE-3, AGT-3)
- [low] JMeter (Performance and load) named 2× in "What is QAOps? Complete Guide for QA Teams" — https://www.qable.io/blog/what-is-qaops (TPE-4)
- [low] Appium (Mobile native and hybrid) named 1× in "What is QAOps? Complete Guide for QA Teams" — https://www.qable.io/blog/what-is-qaops
- [low] Cypress (Web UI) named 1× in "What is QAOps? Complete Guide for QA Teams" — https://www.qable.io/blog/what-is-qaops (TPE-3)
- [low] Grafana (Observability and monitoring) named 1× in "What is QAOps? Complete Guide for QA Teams" — https://www.qable.io/blog/what-is-qaops (OPS-6)
- [low] Snyk (Security) named 1× in "What is QAOps? Complete Guide for QA Teams" — https://www.qable.io/blog/what-is-qaops
- [low] ZAP (Security) named 1× in "What is QAOps? Complete Guide for QA Teams" — https://www.qable.io/blog/what-is-qaops
- [medium] Selenium (Web UI) named 17× in "What Is QAOps? Framework, Life Cycle, and Best Practices" — https://www.testmuai.com/blog/guide-to-implement-qaops-framework/ (TPE-3)
- [medium] Selenium Grid (Browsers and devices) named 8× in "What Is QAOps? Framework, Life Cycle, and Best Practices" — https://www.testmuai.com/blog/guide-to-implement-qaops-framework/
- [medium] Datadog (Observability and monitoring) named 3× in "What Is QAOps? Framework, Life Cycle, and Best Practices" — https://www.testmuai.com/blog/guide-to-implement-qaops-framework/ (OPS-5, OPS-6)
- [medium] Playwright (Web UI) named 3× in "What Is QAOps? Framework, Life Cycle, and Best Practices" — https://www.testmuai.com/blog/guide-to-implement-qaops-framework/ (TPE-3, AGT-3)
- [low] JUnit (Developer tests) named 2× in "What Is QAOps? Framework, Life Cycle, and Best Practices" — https://www.testmuai.com/blog/guide-to-implement-qaops-framework/
- [low] LambdaTest (Browsers and devices) named 1× in "What Is QAOps? Framework, Life Cycle, and Best Practices" — https://www.testmuai.com/blog/guide-to-implement-qaops-framework/
- [low] Playwright MCP (Agentic authoring and healing) named 1× in "What Is QAOps? Framework, Life Cycle, and Best Practices" — https://www.testmuai.com/blog/guide-to-implement-qaops-framework/
- [medium] Appium (Mobile native and hybrid) named 4× in "What is QAOps? Lifecycle, Benefits & Best Practices Guide" — https://testgrid.io/blog/qaops/
- [medium] Cypress (Web UI) named 3× in "What is QAOps? Lifecycle, Benefits & Best Practices Guide" — https://testgrid.io/blog/qaops/ (TPE-3)
- [medium] Selenium (Web UI) named 3× in "What is QAOps? Lifecycle, Benefits & Best Practices Guide" — https://testgrid.io/blog/qaops/ (TPE-3)
- [low] Playwright (Web UI) named 1× in "What is QAOps? Lifecycle, Benefits & Best Practices Guide" — https://testgrid.io/blog/qaops/ (TPE-3, AGT-3)
- [low] JMeter (Performance and load) named 1× in "What is QAOps? Methodologies, Process & Benefits" — https://testsigma.com/blog/what-is-qaops/ (TPE-4)
