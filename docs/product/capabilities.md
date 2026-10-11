# 2 · The product and its capabilities

What Keystone is made of, which QA/QE branches and tools it reaches, and how deep. The machine-readable source is `catalogue/capabilities.json` and `catalogue/integrations.json` (#497 makes the first the full landscape).

## How it fits together

![Library, generator and client framework](diagrams/architecture.svg)

| Part                          | What it is                                                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Engine** (the brain)        | Rules from the books and standards, KPIs, test design check, release gate, run policy, traceability, carved services       |
| **Modules**                   | Capabilities with a version and lifecycle: web, api, api-layers, mobile, data, mail, perf, security, a11y, visual and more |
| **Adapters and tool bridges** | Ports to the client's ecosystem (CI, trackers, test management, secrets, notifications …) and bridges to every test tool   |
| **Generator and CLI**         | Guided setup, generation of keystone-<client>, scaffolds, delivery, licence, assessment                                    |
| **Client framework**          | keystone-<client>: the client's domains, cases, CI and configuration on the licensed library; owned by the client          |

## Tool parity (ADR 0019)

Tools are peers. Keystone carves the best idea of each tool into the engine once and offers it to every tool in the branch, so a client keeps Cypress, Selenium, JMeter or NeoLoad and loses nothing.

![Parity levels P0 to P4](diagrams/parity.svg)

Target: P3 for every recognised open-source tool; P2 for commercial tools, driven through their CLI or API on the client's own licence (never resold, never a paid plan for proof).

### Carved capabilities

| Branch       | Idea and source                                                                                              | Engine capability for every tool in the branch                         |
| ------------ | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Web UI       | Auto-wait and actionability, trace, fixtures, routing, storage state (Playwright)                            | Wait policy, evidence trace, network control, session reuse            |
| Web UI       | Time-travel snapshots, intercept (Cypress); services, multiremote (WebdriverIO); BiDi, Grid (Selenium)       | Step snapshots, stubbing, multi-session journeys, standards transport  |
| Web UI       | Model- and risk-based design (Tosca); plain-language steps (testRigor); self-healing (mabl)                  | Risk-based selection, readable steps, deterministic locator healing    |
| Performance  | As-code workload and SLA profiles, dynamic-value correlation, trend analysis (NeoLoad, LoadRunner)           | Workload models, SLA profiles, correlation rules, baselines and trends |
| Performance  | Thresholds as code (k6); open and closed workload models (Gatling); protocol breadth (JMeter)                | SLA gate; one workload vocabulary across tools                         |
| API          | Collections and environments (Postman); data-driven features (Karate); property-based fuzzing (Schemathesis) | Layers L0–L4 from one spec for any API tool                            |
| Mobile       | Declarative flows and auto-wait (Maestro); in-process synchronisation (Espresso)                             | One device matrix and mobile wait policy                               |
| Security     | Baselines with expiry (ZAP); fix advice (Snyk)                                                               | One findings model (SARIF), severity gate, expiring suppressions       |
| Visual, a11y | Review-and-approve baselines (Percy, Chromatic); guided manual checks (Deque)                                | Baseline approval workflow; WCAG mapping with guided checks            |

Carved capabilities stay deterministic (ADR 0011): healing and correlation are rules with recorded decisions, not model calls.

## Coverage by test level

| Level                    | Branches that serve it                                                     |
| ------------------------ | -------------------------------------------------------------------------- |
| Component and unit       | Developer tests, mutation, static analysis                                 |
| Integration and contract | API layers L0–L2, consumer-driven contracts, virtual services, data checks |
| System                   | Web, API L3–L4, mobile, desktop, messaging, all non-functional branches    |
| Acceptance               | BDD, end-to-end journeys, accessibility, localization, compliance          |
| Production (shift-right) | Deploy-triggered checks, synthetic monitoring, observability links         |

## The landscape: every branch, every recognised tool

Today: **✓** built (tool named at its parity level), **◐** built, live proof pending, **○** planned. Every branch keeps an open-source or free option.

### Functional

| Branch                   | Open source and free                                                                               | Commercial                                                                     | Today                                               | Cards          |
| ------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------- | -------------- |
| Web UI                   | Playwright, Cypress, Selenium, WebdriverIO, Puppeteer, TestCafe, Nightwatch, Robot Framework       | Tricentis Tosca, Katalon, testRigor, mabl, Ranorex, OpenText UFT One, Leapwork | ✓ Playwright P3 · Cypress, Selenium, WebdriverIO P1 | #72, #73, #500 |
| API and services         | Playwright request, Postman/Newman (free), Bruno, REST Assured, Karate, Hurl, SoapUI, Schemathesis | ReadyAPI, Postman Enterprise                                                   | ✓ Playwright P3, L0–L4 · others P1                  | #501, #200     |
| Contracts                | Pact, Specmatic, Spring Cloud Contract                                                             | PactFlow                                                                       | ○                                                   | #113           |
| Mobile native and hybrid | Appium, Maestro, Espresso, XCUITest, Detox                                                         | Perfecto, Kobiton                                                              | ◐ Appium                                            | #27, #53, #502 |
| Browsers and devices     | Selenium Grid, Playwright projects, local emulators                                                | BrowserStack, Sauce Labs, LambdaTest                                           | ✓                                                   | #116           |
| Developer tests          | JUnit, TestNG, pytest, Jest, Vitest, NUnit, xUnit, Mocha                                           | —                                                                              | ✓ P1 import                                         | #505           |
| BDD and acceptance       | Cucumber, Reqnroll, Behave, Gauge, Robot Framework                                                 | —                                                                              | ○                                                   | #202, #505     |
| GraphQL, gRPC, messaging | GraphQL clients, grpcurl and ghz, Kafka and RabbitMQ through Testcontainers, AsyncAPI              | —                                                                              | ○                                                   | #48            |
| Desktop                  | WinAppDriver, FlaUI, Appium Windows and Mac drivers, pywinauto                                     | Tosca, Ranorex, UFT One                                                        | ○                                                   | #48            |
| Data and ETL             | PostgreSQL, MySQL/MariaDB, MongoDB/FerretDB checks, Great Expectations, Soda Core, dbt tests       | Tricentis Data Integrity, QuerySurge                                           | ✓ database checks                                   | #118           |
| Email and one-time codes | Mailpit, GreenMail                                                                                 | Mailosaur                                                                      | ✓                                                   | #260           |
| AI features and low-code | promptfoo, DeepEval, Ragas                                                                         | LangSmith, Arize                                                               | ○                                                   | #48, #285      |

### Non-functional (ISO/IEC 25010)

| Branch                         | Open source and free                                            | Commercial                                                    | Today                         | Cards            |
| ------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------- | ---------------- |
| Performance and load           | k6, JMeter, Gatling, Locust, Artillery                          | NeoLoad, OpenText LoadRunner, BlazeMeter, Grafana Cloud k6    | ✓ k6 P3 · others P1           | #498, #499       |
| Front-end speed and render     | Lighthouse, WebPageTest, browser timing                         | SpeedCurve, Calibre                                           | ✓                             | —                |
| Security                       | ZAP, Nuclei, Trivy, Semgrep, OSV-Scanner, Dependency-Check      | Burp Suite Enterprise, Snyk, Checkmarx, Veracode              | ✓ ZAP P3, authz and injection | #503, #280, #282 |
| Accessibility                  | axe-core, Pa11y, Lighthouse                                     | Deque axe DevTools, Siteimprove, Level Access                 | ✓ axe P3                      | #504             |
| Visual                         | Keystone visual lens, BackstopJS, Lost Pixel                    | Applitools, Percy, Chromatic                                  | ✓                             | #504             |
| Responsive and compatibility   | Viewport matrix, device emulation                               | Device clouds                                                 | ✓                             | #116             |
| Resilience and chaos           | Toxiproxy, Chaos Mesh, LitmusChaos                              | Gremlin, AWS FIS, Azure Chaos Studio                          | ✓ route faults                | #507, #115       |
| Localization                   | Locale matrix, pseudo-localization                              | —                                                             | ○                             | #114             |
| Compliance and privacy         | Keystone rule engine                                            | —                                                             | ○                             | #287             |
| Observability and monitoring   | OpenTelemetry, Prometheus, Grafana, journeys as monitors        | Datadog, Dynatrace, New Relic, Checkly                        | ○                             | #203, #286       |
| Virtual services and test data | WireMock, Mountebank, Hoverfly, Microcks, Testcontainers, Faker | Broadcom DevTest, Parasoft Virtualize, Tonic, Delphix, K2view | ○                             | #506, #204       |
| Code quality and mutation      | SonarQube, Stryker, PIT                                         | SonarQube Cloud, Codacy                                       | ○ mutation KPI                | #505, #490       |

### Ecosystem (integrations)

| Branch                             | Open source and free                              | Commercial                            | Today | Cards |
| ---------------------------------- | ------------------------------------------------- | ------------------------------------- | :---: | ----- |
| Test management                    | Kiwi TCMS (live-proven), TestLink, Qase free      | Xray, TestRail, Azure Test Plans      |   ✓   | #117  |
| CI                                 | Jenkins, GitLab, Gitea/Forgejo Actions            | GitHub Actions, Azure Pipelines       |   ✓   | —     |
| Secrets                            | OpenBao/Vault, Infisical, macOS Keychain          | 1Password, Bitwarden, AWS, Azure, GCP |   ✓   | —     |
| Notifications                      | Mattermost, ntfy, webhook                         | Slack, Teams                          |   ✓   | —     |
| Trackers (read tickets, file bugs) | GitHub Issues, GitLab, Gitea, Redmine             | Jira, Azure Boards, Linear            |   ○   | #488  |
| Cloud and code discovery           | Terraform/OpenTofu, compose, Kubernetes manifests | AWS, Azure, GCP APIs                  |   ○   | #490  |
| Coding agents (client opt-in)      | OpenCode, Continue, Goose, Cline with Ollama      | Claude Code, Codex, Copilot           |   ✓   | #46   |
