# 6 · Software requirements specification

Structure after ISO/IEC/IEEE 29148. Each requirement has an id, a statement, its status in the code today and the cards that carry it. Status: **Built** (in a release, proven), **Partial** (built, part missing or not proven live), **Missing** (not built). Every Built or Partial claim is proven by the tests named in `docs/product/srs-evidence.json`; `npm run verify` fails a claim whose tests are missing or failing (#536). The gap analysis ([gap-analysis.md](gap-analysis.md)) and the plan ([plan.md](plan.md)) are derived from this table; cards cite requirement ids.

## 1. Scope

In scope: the library, the generator and the tools that assess, deliver, operate and evolve client frameworks ([capabilities](capabilities.md)). Out of scope: hosting clients' systems, reselling third-party tools or licences, calling AI models from Keystone itself (ADR 0011).

## 2. Stakeholders

| Stakeholder      | Needs                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| Owner            | A protected, sellable IP; low operating cost; work that follows the plan without re-explaining    |
| Client sponsor   | Clear current state, target and route; assured quality; evidence for audits; predictable cost     |
| Client testers   | A framework they understand and extend; fast, stable runs; guidance from the CLI and their agents |
| Client engineers | Results in their CI and tools; defects with evidence they can reproduce                           |
| Auditors         | Traceability and standards-cited evidence                                                         |

## 3. Functional requirements

### Generation and setup (GEN)

| Id    | Requirement                                                                                                                                                                                                                                                    | Status  | Cards            |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------- |
| GEN-1 | Generate a client framework repository on the published library from a profile (domains, systems, wants, constraints, plan)                                                                                                                                    | Built   | #363, #364       |
| GEN-2 | A guided CLI builds the profile step by step: client, products and systems, environments, domains and risks, QA branches by need and want, tools per category (open source first), CI, secrets, trackers, plan — with defaults and validation, no JSON editing | Built   | #487, #569       |
| GEN-3 | A product portfolio (several products, one framework), each product's systems prefixed per client convention                                                                                                                                                   | Built   | #472             |
| GEN-4 | Every generated framework passes its own gates and SonarQube Cloud on first push (no committed credentials, no `npx` in CI)                                                                                                                                    | Partial | #484             |
| GEN-5 | Packs, scaffolds and handover kit per domain; large APIs scaffold on request                                                                                                                                                                                   | Built   | #360, #399, #465 |

### Assessment (ASM)

| Id    | Requirement                                                                                                                                          | Status  | Cards      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| ASM-1 | Read the client's tickets (epics, stories, tasks, bugs) from their tracker: Jira, Azure Boards, GitHub, GitLab, Linear, Gitea                        | Partial | #489, #488 |
| ASM-2 | Read the client's code bases: products (languages, frameworks, APIs and specs), existing tests and tools, CI, infrastructure as code and cloud       | Built   | #489       |
| ASM-3 | Detect missing integrations and give guided CLI steps to connect each                                                                                | Built   | #489       |
| ASM-4 | Report as-is, to-be and the route for total QA/QE: scored dimensions (docs/engagement/assessment.md), risks, standards, cost; Markdown, HTML and PDF | Built   | #489       |
| ASM-5 | The report seeds the profile (GEN-2) and the plan; re-runs show progress over time                                                                   | Built   | #489       |
| ASM-6 | Deterministic: rules and parsers, no model; an AI summary only through a client-enabled adapter                                                      | Built   | #489       |

### QA engine (ENG)

| Id    | Requirement                                                                                                                                                                                                                        | Status  | Cards                  |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------- |
| ENG-1 | Licensed runtime carries the versioned rule base from the four books and standards, sealed with the catalogue data (ADR 0022); client strategy lists only applicable rule IDs and why each applies; automation coverage and audits | Partial | #380, #386, #392, #591 |
| ENG-2 | KPI catalogue (book metrics + DORA, SLO, coverage, mutation…) computed from runs and records                                                                                                                                       | Built   | #391, #396             |
| ENG-3 | Test design check (techniques, risks), strict mode in CI, judged on the whole suite                                                                                                                                                | Built   | #383, #478             |
| ENG-4 | Release gate GO / CONDITIONAL / NO-GO with reasons                                                                                                                                                                                 | Built   | #276, #421             |
| ENG-5 | Environment drift and secret sync                                                                                                                                                                                                  | Built   | #263, #474             |

### Capabilities (CAP) — the tentacles

| Id    | Requirement                                                      | Status  | Cards                  |
| ----- | ---------------------------------------------------------------- | ------- | ---------------------- |
| CAP-1 | Web UI, API, API layers L0–L4 (OpenAPI 3 and Swagger 2.0)        | Built   | #22, #465              |
| CAP-2 | Performance, security, accessibility, render, responsive, visual | Built   | #74, M3                |
| CAP-3 | Resilience, email/OTP, database checks, environment knowledge    | Built   | #115, #260, #118, #257 |
| CAP-4 | Mobile native and hybrid on local emulators and device clouds    | Partial | #27, #53, #116         |
| CAP-5 | Consumer-driven contracts (Pact)                                 | Missing | #113                   |
| CAP-6 | Localization lens                                                | Missing | #114                   |
| CAP-7 | GraphQL, gRPC, messaging, desktop, AI evaluation                 | Missing | #48                    |
| CAP-8 | Compliance and privacy checks on journeys                        | Missing | #287                   |

### Tool parity (TPE)

| Id    | Requirement                                                                                                                                                                                    | Status  | Cards                 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------- |
| TPE-1 | Every recognised tool of every QA/QE branch is catalogued as a peer with licence and parity level; the guided CLI and the assessment read the catalogue                                        | Partial | #495, #497            |
| TPE-2 | The engine offers carved capabilities through one tool-neutral contract (wait and locator policy, healing, network control, data, evidence, steps, tags, workload and SLA profiles, baselines) | Partial | #495                  |
| TPE-3 | Web tools at parity P3: Cypress, Selenium (Java, C#, Python, JavaScript), WebdriverIO beside Playwright                                                                                        | Partial | #72, #73              |
| TPE-4 | Performance tools at parity P3: JMeter, Gatling, Locust, Artillery beside k6, with commercial-grade orchestration                                                                              | Partial | #498                  |
| TPE-5 | Commercial tools driven through their CLI or API on the client's licence (NeoLoad, LoadRunner, BlazeMeter, Tosca, Katalon, testRigor, mabl, UFT One, Applitools …)                             | Missing | #499, #500, #504      |
| TPE-6 | API, mobile, security, accessibility, visual, developer-test, BDD, virtualization, data and chaos tools at parity                                                                              | Missing | #501–#507, #200, #202 |
| TPE-7 | Every carved capability has a conformance suite; a tool's parity level is what its bridge passes, never what is claimed                                                                        | Partial | #495                  |

### Data, BI and AI assurance (DQA)

| Id    | Requirement                                                                                                                                                                              | Status  | Cards      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| DQA-1 | Data checks over warehouses, lakes and pipelines in one vocabulary, run through the client's tool (Great Expectations, Soda, dbt, Deequ) or the default                                  | Partial | #118, #512 |
| DQA-2 | Source-to-target reconciliation for ETL, warehouse loads and migrations, at big-data scale (Spark engines, partitions, sampling with stated confidence)                                  | Missing | #512       |
| DQA-3 | Data contracts (ODCS) validated in CI; breaking contract changes fail the change                                                                                                         | Missing | #512       |
| DQA-4 | BI and dashboards: semantic-model rules, report figures reconciled to the source, regression across refreshes and releases, certification evidence (Power BI, Tableau, Looker, Superset) | Missing | #513       |
| DQA-5 | ML models: data and prediction drift, performance and fairness thresholds as cases                                                                                                       | Missing | #519       |
| DQA-6 | LLM, RAG and agent features: evaluation suites with thresholds for accuracy, grounding, safety and cost                                                                                  | Missing | #519, #48  |

### Risk and intelligence (RSK)

| Id    | Requirement                                                                                                                                         | Status  | Cards      |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| RSK-1 | Change impact from code-to-test maps, spec, schema and data-contract diffs, requirement risk and defect history, deterministic                      | Missing | #515       |
| RSK-2 | Every selection explains what ran, what was skipped and why; full runs remain scheduled to measure escapes                                          | Missing | #515       |
| RSK-3 | Predictive selection only through client-enabled adapters (CloudBees Smart Tests, SeaLights, Develocity)                                            | Missing | #515       |
| RSK-4 | A backend change regenerates and runs the affected API layers; breaking changes become defects with layer evidence                                  | Partial | #465, #516 |
| RSK-5 | Explainable quality KPIs and ROI (escaped defects, flaky tests, coverage gaps, execution cost, release risk, trends), exportable to the client's BI | Partial | #396, #517 |

### Supervised agents (AGT)

| Id    | Requirement                                                                                                                                                                       | Status  | Cards |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----- |
| AGT-1 | Client-chosen agents act only through proposals: read-only by default, budgeted, logged, personal data redacted                                                                   | Built   | #46   |
| AGT-2 | One supervised workflow: requirement → test design → automation → run → failure analysis → defect → fix verification → release recommendation; gates and people approve each step | Missing | #518  |
| AGT-3 | Adapters for agentic QA tools (Playwright test agents, Tosca, mabl, KaneAI, testRigor) under the same proposal and approval rules                                                 | Missing | #518  |

### Performance engineering (PRF)

| Id    | Requirement                                                                                                                        | Status  | Cards      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| PRF-1 | A broken performance budget leads to the slow page, endpoint, span, function or query behind it, with evidence                     | Missing | #544       |
| PRF-2 | Time splits into application, database and external calls from the client's traces and profiles                                    | Missing | #544, #203 |
| PRF-3 | Database bottlenecks show the query, its plan and its statistics, read-only                                                        | Missing | #544, #118 |
| PRF-4 | Optimisation suggestions come from deterministic rules with evidence, ranked by expected effect, and are re-measured after the fix | Missing | #544       |

### Evidence and knowledge (EVC)

| Id     | Requirement                                                                                                                                                                                                                              | Status  | Cards      |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| EVC-1  | Each client framework keeps an evidence center: results and evidence of every tool, run history, deployments, defects and tickets, KPIs                                                                                                  | Partial | #530       |
| EVC-2  | Before-and-after Keystone: the assessment baseline per KPI and the change since                                                                                                                                                          | Built   | #530, #489 |
| EVC-3  | Deterministic forecasts of each KPI with intervals; release risk and time to target                                                                                                                                                      | Built   | #530       |
| EVC-4  | Market reference bands from public sources; an optional anonymised aggregate export the client reviews before sending                                                                                                                    | Missing | #530       |
| EVC-5  | Outputs: static report, dataset for the client's BI, auditor evidence pack; no client data leaves the client                                                                                                                             | Partial | #530       |
| EVC-6  | Knowledge intake records provenance for web, files, videos, repositories and conversations; evaluates evidence against product direction, maturity and plan; proposes cited skill, rule, catalogue or product updates for owner approval | Partial | #531, #591 |
| EVC-7  | The QAOps loop (trigger, execute, report, learn) with roles and pipeline health ships in every generated framework                                                                                                                       | Partial | #532       |
| EVC-8  | Market and domain intelligence: cited signals (tool health, competitors, reviews, radars) become scored gap proposals against the SRS, rerun on a schedule                                                                               | Built   | #537       |
| EVC-9  | Clients get domain intelligence in their assessment and evidence center; research providers only as opt-in adapters on the user's licence                                                                                                | Partial | #537       |
| EVC-10 | Keystone 360 dashboard: the IP's QA/QE health and its whole operation, past, present and forecast, with drill-down                                                                                                                       | Partial | #542       |
| EVC-11 | Each client framework's dashboard shows QA/QE health per product and portfolio from the same engine                                                                                                                                      | Partial | #530       |

### Adapters (ADP)

| Id    | Requirement                                                                                                             | Status  | Cards      |
| ----- | ----------------------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| ADP-1 | Every category keeps a built open-source or free option (ratchet)                                                       | Built   | #461       |
| ADP-2 | CI, secrets, notifications, test management, mailboxes, data sources, device clouds                                     | Built   | M7         |
| ADP-3 | Trackers: read tickets, file and update defects (Jira, Azure Boards, GitHub, GitLab, Linear, Gitea, Redmine)            | Partial | #488       |
| ADP-4 | Code-quality platforms (SonarQube) and cloud discovery (AWS, Azure, GCP, Terraform/OpenTofu, Kubernetes)                | Missing | #490       |
| ADP-5 | Data and BI platforms: Snowflake, Databricks, BigQuery, Redshift, Fabric, Power BI, Tableau, Looker, Superset, Metabase | Missing | #512, #513 |

### Traceability and evidence (TRC)

| Id    | Requirement                                                                                                                                             | Status  | Cards            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------- |
| TRC-1 | Requirement ↔ case ↔ outcome traceability                                                                                                               | Built   | #104             |
| TRC-2 | Evidence per failed case (steps, request/response, trace, screenshot) in a defect bundle                                                                | Built   | #29              |
| TRC-3 | Defects trace both ways: defect ↔ cases that reproduce it ↔ latest evidence ↔ tracker ticket; fixed defects are re-verified by their cases              | Partial | #485             |
| TRC-4 | Results mirror to the client's test management tool                                                                                                     | Built   | #117             |
| TRC-5 | Evidence fits the branch: queries and masked sample rows for data, figures and source values for BI, prompts and outputs for AI, traces for shift-right | Missing | #512, #513, #519 |
| TRC-6 | Agent proposals, approvals and gate decisions form an audit trail linked to the evidence                                                                | Missing | #518, #521       |
| TRC-7 | Every requirement and acceptance criterion has an evidence-backed verdict: Verified, Partially verified, Failing, Unverified, Missing or Stale          | Built   | #535             |
| TRC-8 | A verdict counts only executed evidence in the right environment; code links and static traces alone read Unverified                                    | Built   | #535             |
| TRC-9 | Keystone's own SRS statuses are computed from its tests and checked in verify                                                                           | Built   | #536             |

### Delivery and protection (DEL)

| Id    | Requirement                                                                                                                                                                | Status                  | Cards      |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---------- |
| DEL-1 | Versioned deliveries per client, recorded and tagged                                                                                                                       | Built                   | #364       |
| DEL-2 | Per-client offline licence, warn then stop, term ≤ 12 months                                                                                                               | Built (activates 1.0.0) | #378       |
| DEL-3 | Locked build (minified, no source maps); further hardening reviewed with honest limits (code on a client machine can be read; the goal is cost and law, not impossibility) | Partial                 | #378, #492 |
| DEL-4 | Clients see when they fall behind and what an upgrade changes                                                                                                              | Missing                 | #59        |
| DEL-5 | Commercial editions select packs, modules and rule sets from the licence                                                                                                   | Missing                 | #491       |

### Operation (OPS)

| Id    | Requirement                                                                                                                                                         | Status  | Cards      |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| OPS-1 | Local-first execution; hosted CI only for shared gates; local GitHub runner on demand                                                                               | Partial | #223       |
| OPS-2 | Deploy-triggered verification from the client's pipelines and GitOps                                                                                                | Partial | #261       |
| OPS-3 | Client coding agents with read-only MCP, drafts reviewed before they run                                                                                            | Built   | #46        |
| OPS-4 | Shift-right: traffic replay into regression, trace-based checks, synthetic monitoring, canary judgement by the same gates                                           | Missing | #520, #286 |
| OPS-5 | Observability: runs and deployments as events in the client's platform; each failing test links to its backend trace (New Relic, Datadog, Dynatrace, OpenTelemetry) | Missing | #203       |
| OPS-6 | Synthetic monitoring: @monitor journeys run on a schedule or export to Checkly, New Relic, Grafana, Datadog                                                         | Partial | #286       |

### Battleground (BTG)

| Id    | Requirement                                                                                            | Status                  | Cards      |
| ----- | ------------------------------------------------------------------------------------------------------ | ----------------------- | ---------- |
| BTG-1 | Acme / keystone-acme / acme-forge run every released capability on real systems (forge-* products)     | Built (web, API, Forge) | #472       |
| BTG-2 | Real defects of acme-forge systems are filed in a tracker with evidence and traced both ways (TRC-3)   | Missing                 | #486, #485 |
| BTG-3 | forge-mobile and forge-shop-mobile run on a free local emulator                                        | Missing                 | #27, #53   |
| BTG-4 | acme-forge includes data products (forge-data, forge-warehouse, forge-insights) with real data defects | Missing                 | #514       |

## 4. Non-functional requirements

| Id     | Requirement                                                                                                                   | Status         | Cards      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------- |
| NFR-1  | Deterministic: same inputs, same decisions; no model calls in core, modules, generators, CI or gates                          | Built          | ADR 0011   |
| NFR-2  | Security: no credentials in code or config; least-privilege tokens; secrets from vaults (owner: macOS Keychain); TLS verified | Partial        | #484       |
| NFR-3  | Code quality: Keystone and generated frameworks pass SonarQube Cloud quality gates                                            | Missing        | #484       |
| NFR-4  | Cost: no paid plans or owner cards; free tiers stay free plans; local-first                                                   | Built (policy) | memory     |
| NFR-5  | Compatibility: core changes additive; clients upgrade without rewrites                                                        | Built          | ADR 0006   |
| NFR-6  | Usability: every client task is one CLI command or one guided flow, with plain-language output                                | Partial        | GEN-2, ASM |
| NFR-7  | Portability: macOS, Linux, Windows; Docker-compatible runtimes; GitHub, GitLab, Jenkins, Azure, Gitea                         | Partial        | —          |
| NFR-8  | Evidence retention and audit: runs and evidence kept per policy; Regulated edition signs run records                          | Missing        | #493       |
| NFR-9  | Supply chain: SBOM, provenance and signatures for the library and every generated framework                                   | Missing        | #521       |
| NFR-10 | Isolation: in Managed QA each client's data, secrets and evidence are separated; nothing crosses clients                      | Missing        | #521       |
| NFR-11 | Cost visibility: execution time and compute cost recorded per run and trended                                                 | Missing        | #517       |
| NFR-12 | Privacy in evidence: personal data masked in data, BI and AI evidence by default                                              | Partial        | #512, #519 |

## 5. Constraints

Keystone itself is written in TypeScript; its engine is tool-neutral and every recognised tool is a peer (ADR 0014, ADR 0019); owner identity on every commit; card per piece of work; releases dev → stage → main with gates; no AI attribution anywhere.
