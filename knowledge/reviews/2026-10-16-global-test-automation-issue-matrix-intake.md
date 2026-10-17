# Review: Global test automation issue matrix intake

Source: [Global_Test_Automation_Top_50_Issues_Report.pdf](../../docs/supportive-docs/Global_Test_Automation_Top_50_Issues_Report.pdf) (text extracted with `pdftotext -layout`, captured 2026-10-16, extracted-text sha256 `c9d221c990b1`)
Owner disposition: decided — issue matrix retained as a checklist; no new guidance or product work promoted. See [the complete 50-item crosswalk](./2026-10-16-global-test-automation-issue-matrix.md).

## Candidate terms not matched in the product set

- **visual regression** (practices, 4×) — duplicate of CAP-2's visual lens and NFR-004
- **flaky rate** (metrics, 1×) — duplicate of the existing flaky-rate KPI and EXE-004
- **test impact analysis** (practices, 1×) — duplicate of FUN-007 and existing risk/change-impact work (#515)

## Evidence (short excerpts)

- visual regression: "Recommended remediation: Add targeted visual regression with controlled viewport, fonts, locale and animation; combine"
- flaky rate: "Measure: Flaky rate; retry-pass rate; diagnosis time."
- test impact analysis: "Representative technologies: CI sharding/matrices, test impact analysis, caching"

## Lexical matches for review (not dispositions)

- Tools: Playwright (Web UI), Appium (Mobile native and hybrid), Selenium (Web UI), OpenTelemetry (Observability and monitoring), XCUITest (Mobile native and hybrid), Espresso (Mobile native and hybrid), k6 (Performance and load), axe-core (Accessibility), Cypress (Web UI), Grafana (Observability and monitoring), Prometheus (Observability and monitoring), WireMock (Virtual services and test data), ZAP (Security), Applitools (Visual), BrowserStack (Browsers and devices), Gatling (Performance and load), JMeter (Performance and load), Locust (Performance and load), Mountebank (Virtual services and test data), Newman (API and services), Pact (Contracts), Percy (Visual), Postman (API and services), REST Assured (API and services), Sauce Labs (Browsers and devices), Schemathesis (API and services), Grafana k6 (Synthetic monitoring), Playwright projects (Browsers and devices), Selenium Grid (Browsers and devices)
- Metrics: Escaped defects, Risk coverage, Platform coverage, Pass rate, Flaky rate, Feedback time, Quarantine age, Change failure rate, SLO attainment
- Practices and terms: escaped defects, observability, quarantine, SAST, service virtualization, pass rate, acceptance criteria, change failure rate, chaos engineering, cost per run, DAST

_Lexical matches are search aids only. They are not used as evidence of novelty or approval._
