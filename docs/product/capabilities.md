# 2 · The product and its capabilities

What Keystone is made of, which QA/QE branches and tools it reaches, and how deep. Machine-readable sources: `catalogue/landscape.json` (every tool per branch, rendered into the landscape below), `catalogue/capabilities.json` (what the generator selects) and `catalogue/integrations.json` (the ecosystem).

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

Levels are measured, not claimed: each bridge runs the same reference scenario and `tests/core/conformance.spec.ts` computes its level (today Playwright P3, JUnit-reporting tools P1). Target: P3 for every recognised open-source tool; P2 for commercial tools, driven through their CLI or API on the client's own licence (never resold, never a paid plan for proof).

### Carved capabilities

| Branch       | Idea and source                                                                                                                                         | Engine capability for every tool in the branch                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Web UI       | Auto-wait and actionability, trace, fixtures, routing, storage state (Playwright)                                                                       | Wait policy, evidence trace, network control, session reuse                                      |
| Web UI       | Time-travel snapshots, intercept (Cypress); services, multiremote (WebdriverIO); BiDi, Grid (Selenium)                                                  | Step snapshots, stubbing, multi-session journeys, standards transport                            |
| Web UI       | Model- and risk-based design (Tosca); plain-language steps (testRigor); self-healing (mabl)                                                             | Risk-based selection, readable steps, deterministic locator healing                              |
| Performance  | As-code workload and SLA profiles, dynamic-value correlation, trend analysis (NeoLoad, LoadRunner)                                                      | Workload models, SLA profiles, correlation rules, baselines and trends                           |
| Performance  | Thresholds as code (k6); open and closed workload models (Gatling); protocol breadth (JMeter)                                                           | SLA gate; one workload vocabulary across tools                                                   |
| API          | Collections and environments (Postman); data-driven features (Karate); property-based fuzzing (Schemathesis)                                            | Layers L0–L4 from one spec for any API tool                                                      |
| Mobile       | Declarative flows and auto-wait (Maestro); in-process synchronisation (Espresso)                                                                        | One device matrix and mobile wait policy                                                         |
| Security     | Baselines with expiry (ZAP); fix advice (Snyk)                                                                                                          | One findings model (SARIF), severity gate, expiring suppressions                                 |
| Visual, a11y | Review-and-approve baselines (Percy, Chromatic); guided manual checks (Deque)                                                                           | Baseline approval workflow; WCAG mapping with guided checks                                      |
| API          | Spec-driven layers regenerated on every backend change (QA Automation 2.0); breaking-change rules (oasdiff); traffic record and replay (Keploy)         | Spec and traffic diffs regenerate and run the affected layers; breaking changes filed as defects |
| Data         | Expectation library (Great Expectations); readable checks (SodaCL); data contracts (ODCS, datacontract CLI); reconciliation (QuerySurge, iCEDQ)         | One data-check vocabulary over any engine; source-to-target reconciliation; contract diff        |
| BI           | Report certification and before/after regression (Wiiisdom); report figures against the source (QuerySurge BI Tester); model rules (Tabular Editor BPA) | Report-to-source reconciliation, model rules, refresh regression, certification evidence         |
| Selection    | Code-to-test mapping (SeaLights); predictive selection (CloudBees Smart Tests, Develocity)                                                              | Deterministic change impact with an explanation; predictive selection as a client opt-in         |
| Agents       | Planner, generator and healer roles (Playwright test agents); copilots (Tosca, mabl, KaneAI)                                                            | Supervised agent roles for any tool: proposals, approvals, audit trail                           |

Carved capabilities stay deterministic (ADR 0011): healing and correlation are rules with recorded decisions, not model calls.

## Coverage by level, shift-left to shift-right

Everything before release is shift-left: the earlier a check runs, the cheaper the defect it finds. System and acceptance tests count as shift-left when they run automatically on every change in the pipeline; done as a late manual phase they are the traditional middle that Keystone removes. Release and production are shift-right: real traffic and real users feed tests back.

| Shift | Level                    | What Keystone checks there                                                                                                        |
| ----- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Left  | Requirements and design  | Testability and risk of stories (rules), BDD examples, spec and data-contract linting, threat models, accessibility of designs    |
| Left  | Code and component       | Developer tests, static analysis, mutation, component tests, security scans of code and dependencies                              |
| Left  | Integration and contract | API layers L0–L2 from specs, consumer-driven and data contracts, virtual services, database and pipeline checks                   |
| Left  | System                   | Web, API L3–L4, mobile, desktop, messaging, data and BI, AI evaluation, all non-functional branches                               |
| Left  | Acceptance               | BDD journeys, end-to-end flows, accessibility, localization, compliance, report certification                                     |
| Right | Release                  | Deploy-triggered checks, canary and blue-green judgement by the same gates, feature-flag variants                                 |
| Right | Production               | Synthetic monitoring, traffic replay into regression, trace-based checks, data freshness and drift, chaos, links to observability |

## The landscape: every branch, every recognised tool

Today: **✓** built (tool named at its parity level), **◐** built, live proof pending, **○** planned. Every branch keeps an open-source or free option.

<!-- landscape:start (generated from catalogue/landscape.json by node scripts/catalogue-doc.mjs) -->

### Functional

| Branch                                     | Open source and free                                                                               | Commercial                                                                                  | Today                                                                                                                                                       | Cards                |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Web UI                                     | Playwright, Cypress, Selenium, WebdriverIO, Puppeteer, TestCafe, Nightwatch, Robot Framework       | Tricentis Tosca, Katalon, testRigor, mabl, Ranorex, OpenText UFT One, Leapwork              | ✓ Playwright P3 · Cypress, Selenium, WebdriverIO, TestCafe, Nightwatch, Robot Framework P1                                                                  | #72, #73, #500       |
| API and services                           | Playwright request, Postman/Newman (free), Bruno, REST Assured, Karate, Hurl, SoapUI, Schemathesis | ReadyAPI, Postman Enterprise, Katalon Studio                                                | ✓ Playwright request P3 · Postman/Newman (free), Bruno, REST Assured, Karate, Hurl, SoapUI, Schemathesis P1 · API layers L0–L4 from OpenAPI and Swagger 2.0 | #501, #200, #563     |
| Contracts                                  | Pact, Specmatic, Spring Cloud Contract                                                             | PactFlow                                                                                    | ○                                                                                                                                                           | #113                 |
| Mobile native and hybrid                   | Appium, Maestro, Espresso, XCUITest, Detox                                                         | Perfecto, Kobiton, Katalon Studio                                                           | ◐ Appium                                                                                                                                                    | #27, #53, #502, #563 |
| Browsers and devices                       | Selenium Grid, Playwright projects, local emulators                                                | BrowserStack, Sauce Labs, LambdaTest                                                        | ✓ Playwright projects P3 · BrowserStack · Sauce Labs · LambdaTest · ◐ local emulators                                                                       | #116                 |
| Developer tests                            | JUnit, TestNG, pytest, Jest, Vitest, NUnit, xUnit, Mocha                                           | —                                                                                           | ✓ JUnit, TestNG, pytest, Jest, Vitest, NUnit, xUnit, Mocha P1                                                                                               | #505                 |
| BDD and acceptance                         | Cucumber, Reqnroll, Behave, Gauge, Robot Framework                                                 | —                                                                                           | ✓ Cucumber, Reqnroll, Behave, Robot Framework P1                                                                                                            | #202, #505           |
| GraphQL, gRPC, messaging                   | GraphQL clients, grpcurl and ghz, Kafka and RabbitMQ through Testcontainers, AsyncAPI              | —                                                                                           | ○                                                                                                                                                           | #48                  |
| Desktop                                    | WinAppDriver, FlaUI, Appium Windows and Mac drivers, pywinauto                                     | Tosca, Ranorex, UFT One                                                                     | ○                                                                                                                                                           | #48                  |
| Email and one-time codes                   | Mailpit, GreenMail                                                                                 | Mailosaur                                                                                   | ✓ Mailpit P3 · Mailosaur                                                                                                                                    | #260                 |
| Low-code and RPA                           | Robot Framework (RPA)                                                                              | UiPath Test Suite, Tricentis Tosca, Power Automate testing                                  | ○                                                                                                                                                           | #285                 |
| Requirements traceability and verification | OpenFastTrace, LOBSTER, StrictDoc, Doorstop, sphinx-needs                                          | Jama Connect, Siemens Polarion, PTC Codebeamer, IBM DOORS Next, Visure, Ketryx, Trace.Space | ✓ requirement, test case and outcome links from tags                                                                                                        | #535, #536, #485     |

### Data, BI and AI

| Branch                               | Open source and free                                                                                                 | Commercial                                                                               | Today                                          | Cards      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------- | ---------- |
| Data quality: pipelines and big data | Great Expectations, Soda Core, dbt tests, Deequ (Spark), Pandera, Elementary, datacontract CLI (ODCS)                | Monte Carlo, Bigeye, Anomalo, Soda Cloud, Informatica Data Quality                       | ✓ database checks (PostgreSQL, MySQL, MongoDB) | #118, #512 |
| Warehouse, ETL and migration         | SQL reconciliation through the data-source port, dbt audit helpers                                                   | QuerySurge, iCEDQ, Datagaps ETL Validator, RightData, Tricentis Data Integrity, Datafold | ○                                              | #512       |
| BI and dashboards                    | Tabular Editor Best Practice Analyzer, PBI Inspector, DAX Studio, Superset and Metabase APIs, UI tools on dashboards | Wiiisdom (Power BI, Tableau), QuerySurge BI Tester, Datagaps BI Validator, PowerTester   | ○                                              | #513       |
| ML models and data science           | Evidently, Deepchecks, Giskard, MLflow evaluate                                                                      | Arize, Fiddler                                                                           | ○                                              | #519       |
| LLM, RAG and agent features          | promptfoo, DeepEval, Ragas, Giskard, Opik, Arize Phoenix (source-available)                                          | LangSmith, Braintrust, Galileo, Patronus                                                 | ○                                              | #519, #48  |

### Non-functional (ISO/IEC 25010)

| Branch                                        | Open source and free                                                                                                                           | Commercial                                                                                                                     | Today                                                        | Cards            |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ---------------- |
| Performance and load                          | k6, JMeter, Gatling, Locust, Artillery                                                                                                         | NeoLoad, OpenText LoadRunner, BlazeMeter, Grafana Cloud k6                                                                     | ✓ k6 P3 · JMeter, Gatling P1                                 | #498, #499       |
| Front-end speed and render                    | Lighthouse, WebPageTest, browser timing                                                                                                        | SpeedCurve, Calibre                                                                                                            | ✓ browser timing P3                                          | —                |
| Mobile app performance on handsets            | AT&T Video Optimizer, Perfetto, Jetpack Macrobenchmark, Android Studio profilers, Xcode Instruments (xctrace), Firebase Performance Monitoring | Luciq (formerly Instabug)                                                                                                      | ○                                                            | #561             |
| Security                                      | ZAP, Nuclei, Trivy, Semgrep, OSV-Scanner, Dependency-Check, Gitleaks, TruffleHog                                                               | Burp Suite Enterprise, Snyk, Checkmarx, Veracode, GitGuardian                                                                  | ✓ ZAP P3 · authorization and injection tests from the spec   | #503, #280, #282 |
| Accessibility                                 | axe-core, Pa11y, Lighthouse                                                                                                                    | Deque axe DevTools, Siteimprove, Level Access                                                                                  | ✓ axe-core P3                                                | #504             |
| Visual                                        | Keystone visual lens, BackstopJS, Lost Pixel                                                                                                   | Applitools, Percy, Chromatic                                                                                                   | ✓ Keystone visual lens P3                                    | #504             |
| Responsive and compatibility                  | Viewport matrix, device emulation                                                                                                              | Device clouds                                                                                                                  | ✓ Viewport matrix P3 · device emulation P3 · ◐ Device clouds | #116             |
| Resilience and chaos                          | Toxiproxy, Chaos Mesh, LitmusChaos                                                                                                             | Gremlin, AWS FIS, Azure Chaos Studio                                                                                           | ✓ route faults                                               | #507, #115       |
| Localization                                  | Locale matrix, pseudo-localization                                                                                                             | —                                                                                                                              | ○                                                            | #114             |
| Compliance and privacy                        | Keystone rule engine                                                                                                                           | —                                                                                                                              | ◐ rule engine (planned checks)                               | #287             |
| Observability and monitoring                  | OpenTelemetry, Prometheus, Grafana, journeys as monitors, Firebase Performance Monitoring                                                      | Datadog, Dynatrace, New Relic, Checkly, Luciq (formerly Instabug)                                                              | ○                                                            | #203, #286, #564 |
| Virtual services and test data                | WireMock, Mountebank, Hoverfly, Microcks, Testcontainers, Faker, mitmproxy, Proxyman                                                           | Broadcom DevTest, Parasoft Virtualize, Tonic, Delphix, K2view, Charles Proxy                                                   | ○                                                            | #506, #204, #562 |
| Code quality and mutation                     | SonarQube, Stryker, PIT                                                                                                                        | SonarQube Cloud, Codacy                                                                                                        | ◐ mutation score KPI                                         | #505, #490       |
| Synthetic monitoring                          | Keystone scheduled journeys, Uptime Kuma, Prometheus blackbox exporter, Grafana k6                                                             | Checkly, New Relic Synthetics, Datadog Synthetics, Grafana Cloud Synthetic Monitoring, Dynatrace Synthetic, Elastic Synthetics | ◐ @monitor journeys, read-only                               | #286, #520       |
| Profiling and bottleneck analysis (code, API) | Grafana Pyroscope, async-profiler, clinic.js, py-spy, pprof, dotnet-trace, Chrome DevTools performance traces                                  | New Relic, Datadog Continuous Profiler, Dynatrace, AppDynamics, JProfiler, YourKit                                             | ◐ perf budgets with metrics per run                          | #544, #203       |
| Database performance analysis                 | EXPLAIN ANALYZE, pg_stat_statements, pgBadger, pt-query-digest, MongoDB profiler                                                               | Datadog Database Monitoring, SolarWinds Database Performance Analyzer, Redgate SQL Monitor                                     | ◐ read-only database checks                                  | #544, #118       |

### Agentic and AI-assisted QA

Agents propose; Keystone's gates and people decide (ADR 0011). Each tool is reached as a client-enabled adapter.

| Branch                        | Open source and free                                                                                              | Commercial                                                                                              | Today                                                                                                        | Cards     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------- |
| Agentic authoring and healing | Playwright test agents (planner, generator, healer), Playwright MCP, browser-use; coding agents with local models | mabl, Tricentis Tosca Copilot and agents, Katalon, testRigor, LambdaTest KaneAI, Momentic, QA.tech      | ✓ Playwright test agents (planner, generator, healer) · client agents with read-only MCP and reviewed drafts | #46, #518 |
| Test impact and selection     | Keystone change impact (deterministic), coverage maps                                                             | CloudBees Smart Tests (Launchable), Tricentis SeaLights, Gradle Develocity, BrowserStack test selection | ◐ run policy by tags, changed-file runs                                                                      | #515      |
| Unit-test generation          | EvoSuite, Pynguin                                                                                                 | Diffblue Cover, Qodo                                                                                    | ○                                                                                                            | #505      |
| Traffic and trace based tests | Keploy, GoReplay, Tracetest                                                                                       | Speedscale                                                                                              | ○                                                                                                            | #520      |

<!-- landscape:end -->

### Ecosystem (integrations)

| Branch                             | Open source and free                                        | Commercial                                                                                | Today | Cards            |
| ---------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- | :---: | ---------------- |
| Test management                    | Kiwi TCMS (live-proven), TestLink, Qase free                | Xray, TestRail, Azure Test Plans                                                          |   ✓   | #117             |
| CI                                 | Jenkins, GitLab, Gitea/Forgejo Actions                      | GitHub Actions, Azure Pipelines                                                           |   ✓   | —                |
| Secrets                            | OpenBao/Vault, Infisical, macOS Keychain                    | 1Password, Bitwarden, AWS, Azure, GCP                                                     |   ✓   | —                |
| Notifications                      | Mattermost, ntfy, webhook                                   | Slack, Teams                                                                              |   ✓   | —                |
| Trackers (read tickets, file bugs) | GitHub Issues, GitLab, Gitea, Redmine                       | Jira, Azure Boards, Linear                                                                |   ◐   | #488             |
| Cloud and code discovery           | Terraform/OpenTofu, compose, Kubernetes manifests           | AWS, Azure, GCP APIs                                                                      |   ○   | #490             |
| Data and BI platforms              | PostgreSQL, DuckDB, Apache Spark, Trino, Superset, Metabase | Snowflake, Databricks, BigQuery, Redshift, Microsoft Fabric and Power BI, Tableau, Looker |   ◐   | #118, #512, #513 |
| Coding agents (client opt-in)      | OpenCode, Continue, Goose, Cline with Ollama                | Claude Code, Codex, Copilot                                                               |   ✓   | #46              |

## Requirement verification

Linking a requirement to code is not proof that the code satisfies it. Keystone's verification ledger (#535) gives every requirement and every acceptance criterion from the client's tracker a verdict computed from evidence:

| Verdict            | When                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| Verified           | Every acceptance criterion has a case that passed in the latest run of the environment that matters |
| Partially verified | Some criteria have passing cases; others have none                                                  |
| Failing            | A case linked to the requirement fails, or its defect is open                                       |
| Unverified         | Code changes reference it, or a static link exists, but no executed test proves it                  |
| Missing            | No code change, no case, no contract check refers to it                                             |
| Stale              | The requirement changed after its last verification                                                 |

Evidence per verdict: the run, case, step (expected and actual) and environment; the commits and pull requests that name the requirement; contract checks (API layers from the spec verify the implementation at runtime); defects traced both ways (#485). Acceptance criteria come from the ticket (Given/When/Then or bullet lists) and link to cases with `@ac:` tags. A model may only propose links for review (ADR 0011). Keystone proves it on itself first: its own SRS statuses are computed from its tests (#536).

## Bottleneck analysis and optimisation

A broken performance budget is where the work starts, not where it ends (#544). Keystone follows the evidence down the stack and ends with a suggestion a developer can act on, measured again after the fix.

| From                         | To                                                                  | Evidence                                                                               |
| ---------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Graph: a KPI or budget trend | The run and journey where it broke                                  | Evidence center trends, budgets per metric                                             |
| Journey or load profile      | The slow page or endpoint                                           | Render metrics (Lighthouse, browser traces); per-request timings (k6, JMeter, Gatling) |
| Endpoint                     | Where the time goes: application, database, external calls          | Distributed traces through the client's observability (#203)                           |
| Application time             | The hot function                                                    | Continuous profiling (Pyroscope, async-profiler, clinic.js, py-spy, pprof)             |
| Database time                | The query and its plan                                              | `EXPLAIN ANALYZE`, pg_stat_statements, slow-query logs                                 |
| Cause                        | A ranked optimisation suggestion, then the before-and-after measure | Deterministic rules with their evidence; a model only as an opt-in adapter             |

Rules cover the causes that recur in practice: a sequential scan where an index fits, N+1 queries, chatty service calls, oversized payloads, missing caching and compression, render-blocking resources, memory and garbage-collection pressure, connection-pool exhaustion.

## Dashboards: one engine, two viewpoints

Quality health is tracked in one place per viewpoint, with the same engine underneath: at-a-glance tiles, the past (trends, releases, runs), the present, and the future (plan and forecast), every number linking to the card, test, run or source behind it.

| Viewpoint                        | For                       | Shows                                                                                                                                                                                      | Card |
| -------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| Keystone 360 (the IP)            | The owner                 | Requirements proven by tests, code quality, tests and CI, tool parity, delivery flow (DORA for the IP), plan and forecast per release, product book versions, knowledge and market signals | #542 |
| Evidence center (each framework) | Client sponsors and teams | QA/QE health per product and portfolio (Acme: the forge products), defects and tickets, KPIs, before and after Keystone, forecasts                                                         | #530 |

Live and interactive: `npm run insights -- up | load --client acme --repo <path> | provision` runs Postgres and Metabase (open source) in Docker locally, loads Keystone's and a client's quality data (runs accumulate, so history grows with every load) and provisions both dashboards from code (`scripts/lib/insights-dashboards.mjs`); every chart drills through to the cases, defects and tickets behind it, filtered by product and domain. Keystone 360 holds the whole product set in tabs (scorecard against targets, plan and release forecast, requirements and their proof, rules against standards, capabilities and tools, SDLC stacks, KPIs, market and knowledge, documents, delivery); the client dashboard opens on health per product with a verdict. A static snapshot remains: `npm run dashboard` writes the Keystone 360 page from the repository, git and the GitHub and SonarQube APIs; a source it cannot read is named on the page, never shown as zero. Hosted dashboards (Grafana, Metabase, Superset, Power BI) read the same dataset when a team wants one; the GitHub Project stays the source of truth for work.

## Evidence center

Every client framework keeps its own evidence center (#530): the place a sponsor, an auditor or a tester goes to see what quality was, is and will be. It runs where the framework runs; its data never leaves the client.

![Evidence center](diagrams/evidence-center.svg)

| Holds                         | From                                                                                       | Gives                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Results and evidence          | Every run of every tool (results model), defect bundles, traces, screenshots, data samples | Drill-down from any number to the case, step and evidence behind it           |
| History                       | Run history, deployments (DORA), defects and their tickets, quarantine                     | Trends per domain, product, branch and tool                                   |
| KPIs and QA metrics           | The KPI catalogue: book metrics, DORA, SLOs, flakiness, coverage, leakage, cost per run    | Explained values with targets and the evidence each is computed from          |
| Baseline and before-and-after | The assessment's as-is, captured before Keystone (#489)                                    | Progress since Keystone started, per KPI: what changed and by how much        |
| Forecasts                     | Trends of the history (deterministic, with intervals)                                      | Where each KPI is heading, release risk, when a target will be met            |
| Market reference              | Public benchmarks (DORA bands, industry surveys) curated through knowledge intake          | Where the client stands against the market, without sharing any of their data |

Outputs: a static report in the repository, a dataset (CSV, JSON, Parquet) for the client's BI (Power BI, Grafana, Superset), and the evidence pack an auditor signs off.

**No client data in Keystone — by design.** Keystone is a library the client runs, not a service they send data to. SaaS quality platforms gather every customer's data centrally and learn across it; that brings lock-in, data-residency reviews and a processor role in every contract. Keystone takes the other road: the client keeps all data; Keystone's intelligence comes from the rules and practices in the library, the client's own history, public market benchmarks, the Acme battleground, and — only if a client chooses — an anonymised aggregate KPI snapshot they review before sending (no names, no test content, values in bands). Regulated, air-gapped and privacy-first clients can buy it for exactly that reason.

## Knowledge intake

Keystone learns the way its owner does (#531, `npm run knowledge -- add <url|file>`; records in `knowledge/`): from a web page, a document, a YouTube talk, a chat or agent session. Each source is recorded with its address, date and fingerprint; the practices, tools and metrics it mentions are matched against the catalogue; what is new becomes a proposal the owner approves into the landscape, the rules, the practices or the book. Capture and matching are deterministic; a summary by a model is only an opt-in adapter (ADR 0011). Short cited excerpts are kept, never whole copies of someone else's work.

| Source       | Captured by                                                                   |
| ------------ | ----------------------------------------------------------------------------- |
| Web page     | URL, readable text                                                            |
| File         | Markdown, text, HTML, captions (VTT, SRT); PDF and Word once exported to text |
| Video        | YouTube captions (the published transcript)                                   |
| Conversation | An exported chat or agent session (JSON)                                      |

**Market and domain intelligence** (#537) builds on the intake: Keystone watches competitors, tools and the domain — open-source health from GitHub (releases, activity), vendor documentation, public reviews, technology radars — and turns cited signals into gap proposals scored by evidence quality, demand, effort and value against its SRS, rerun on a schedule. Free sources first; research providers (Perplexity, AlphaSense, Crayon, G2) only as opt-in adapters on a licence the user holds. Clients get the same for their own domain through the assessment and the evidence center's market bands.

## Practices Keystone carries

The know-how behind the tools: each practice makes results more reliable or cheaper, and Keystone runs it the same way with whatever tool the client has.

| Practice                                                                        | Reliable                                        | Saves cost                                                 | Keystone today                            | Cards           |
| ------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------- | --------------- |
| Spec-driven API layers, regenerated on every backend change (QA Automation 2.0) | Contract defects caught at the layer that broke | No hand-written API suites; changes absorbed automatically | ✓ layers L0–L4 · ○ regeneration on change | #22, #465, #516 |
| Risk-based testing and change impact                                            | Effort follows business risk                    | Runs only what the change needs                            | ◐ risks in profile, run policy            | #515            |
| Contracts between teams (consumer-driven, data contracts)                       | Integration breaks found before deploy          | Fewer end-to-end environments                              | ○                                         | #113, #512      |
| Data reconciliation and quality checks in the pipeline                          | Wrong numbers never reach a dashboard           | Late data defects are the costliest                        | ◐ database checks                         | #512, #513      |
| Shift-left static checks (story testability, spec lint, accessibility lint)     | Defects prevented, not found                    | Cheapest defect is the one never coded                     | ◐ rules, design check                     | #383            |
| Mutation and property-based testing                                             | Tests proven to catch faults                    | Fewer weak tests to maintain                               | ○ mutation score KPI                      | #505            |
| Service virtualization and ephemeral environments                               | Deterministic dependencies                      | No shared, idle environments                               | ◐ network control                         | #506, #204      |
| Flaky-test quarantine with expiry                                               | Trustworthy red and green                       | No re-run waste                                            | ✓                                         | #109            |
| Failure triage, known failures, defect bundles with evidence                    | Reproducible defects                            | Less investigation time                                    | ✓                                         | #29             |
| Traffic replay and trace-based testing                                          | Tests reflect real use                          | Regression suites from production for free                 | ○                                         | #520            |
| Synthetic monitoring and canary judgement                                       | Problems seen before users report them          | Smaller blast radius                                       | ○                                         | #520, #286      |
| Quality intelligence and ROI                                                    | Decisions on evidence                           | Execution cost visible per run                             | ◐ KPI catalogue, gate                     | #517            |
| Supervised agents in a governed workflow                                        | Every proposal reviewed and audited             | Faster authoring and triage                                | ◐ client agents                           | #518            |
