# 9 · Plan

Releases in the order the work happens; within a release, cards run top to bottom. The 0.10.0–0.12.0 order follows the [expansion assessment](expansion.md), approved by the owner on 2026-10-11. Every card cites SRS ids. The plan changes only when the owner's thinking changes: brainstorm first, then a new version of this product set.

![Roadmap](../../../docs/product/diagrams/roadmap.svg)

## Release plan (groomed 2026-10-12)

Every open card was groomed against the Definition of Ready (`npm run groom`): 66 of 83 ready (16 proposed wait for the owner), XL cards split (#27 → #566, #567; #73 → #568; #487 → #569), #200 merged into #501, priority by release (0.9.0 P0, 0.10.0 P1, later P2) and a size on every card. Effort is the sum of sizes (XS 0.1, S 0.5, M 1.5, L 4 days); target dates are the owner's decision, recorded in Keystone 360's decision inbox.

| Release | Open cards | Active now | Groomed effort (days) | Target date         |
| ------- | ---------- | ---------- | --------------------- | ------------------- |
| 0.9.0   | 17         | 11         | 26.1                  | owner decides (360) |
| 0.10.0  | 18         | 4          | 59.5                  | owner decides (360) |
| 0.11.0  | 7          | 1          | 19.5                  | owner decides (360) |
| 0.12.0  | 16         | 4          | 39.0                  | owner decides (360) |
| 1.0.0   | 6          | 2          | 12.6                  | owner decides (360) |

New cards land in the inbox with a recommended release; grooming runs before each release starts.

## 0.9.0 — Mobile, client onboarding, evidence (M4)

| #   | Card             | Outcome                                                                                  | SRS                 |
| --- | ---------------- | ---------------------------------------------------------------------------------------- | ------------------- |
| 0   | #591             | Knowledge homes and four-repository cleanup are reconciled before the next product phase | EVC-6, ENG-1        |
| 1   | #483, #496, #511 | The product set and its versioned book govern every session                              | —                   |
| 2   | #484             | Keystone and generated frameworks pass SonarQube Cloud                                   | NFR-2, NFR-3, GEN-4 |
| 3   | #495             | Tool-parity engine contract with conformance suites (E1)                                 | TPE-2, TPE-7        |
| 4   | #497             | Tool landscape catalogue: every recognised tool per branch, as peers                     | TPE-1               |
| 4a  | #531             | Knowledge intake: sources become reviewed proposals                                      | EVC-6               |
| 4b  | #542             | Keystone 360 dashboard                                                                   | EVC-10              |
| 4c  | #551, #556, #557 | Keystone 360 decision cockpit; client 360 with inside and outside the box                | EVC-10, EVC-11      |
| 4d  | #555, #558, #559 | Keystone review on every PR; backlog groomed; platform coverage KPI fixed                | —                   |
| 5   | #488             | Tracker adapters: GitHub, GitLab, Gitea, Redmine, Jira, Azure Boards, Linear             | ADP-3               |
| 6   | #485             | Defects traced both ways to cases, evidence and tickets                                  | TRC-3               |
| 6a  | #536             | Keystone's own SRS statuses computed from its tests                                      | TRC-9               |
| 7   | #486             | Acme's real defects filed with evidence                                                  | BTG-2               |
| 8   | #53, #27, #116   | Mobile proven on a free local Android emulator (forge-mobile, forge-shop-mobile)         | CAP-4, BTG-3        |
| 8a  | #566, #567       | iOS native on the simulator; hybrid webview contexts                                     | CAP-4               |
| 9   | #487             | Guided CLI builds a client profile, tools per branch from the catalogue                  | GEN-2, NFR-6        |
| 10  | #261, #223       | Deploy-triggered demo from keystone-acme; local runner proof (owner runs two commands)   | OPS-1, OPS-2        |
| 11  | #379             | Owner reviews the client guide and strategy documents                                    | —                   |
| 12  | #136             | Release 0.9.0                                                                            | —                   |

## 0.10.0 — Assessment, risk intelligence, data and BI assurance, web and performance parity (M8)

| #   | Card           | Outcome                                                                           | SRS             |
| --- | -------------- | --------------------------------------------------------------------------------- | --------------- |
| 1   | #489           | Assessment: as-is, to-be and a costed roadmap re-measured quarterly (E7)          | ASM-1..6        |
| 1a  | #530           | Evidence center in every client framework: baseline, history, KPIs, forecasts     | EVC-1..5        |
| 1b  | #535           | Requirement verification ledger                                                   | TRC-7, TRC-8    |
| 1c  | #537           | Market and domain intelligence                                                    | EVC-8, EVC-9    |
| 1d  | #569           | Guided setup detects the client environment, ports what exists, installs the rest | GEN-2, ASM-2    |
| 1e  | #553, #554     | Manual test intelligence; end-to-end traceability to production                   | TRC             |
| 2   | #516           | Spec-driven regeneration on every backend change (E5)                             | RSK-4           |
| 3   | #515           | Risk intelligence and change impact (E6)                                          | RSK-1..3        |
| 4   | #514           | acme-forge data products (E4)                                                     | BTG-4           |
| 5   | #512           | Data quality: pipelines, big data, warehouses, ETL, contracts (E2)                | DQA-1..3, ADP-5 |
| 6   | #513           | BI and dashboard testing (E3)                                                     | DQA-4, ADP-5    |
| 7   | #490           | Code-quality and cloud discovery adapters                                         | ADP-4           |
| 8   | #72, #73, #568 | Cypress, Selenium and WebdriverIO at parity P3                                    | TPE-3           |
| 8a  | #561           | Mobile app performance on handsets (Video Optimizer, Perfetto, Instruments)       | PRF             |
| 9   | #498           | JMeter, Gatling, Locust, Artillery at parity with workload and SLA profiles       | TPE-4           |
| 10  | #508           | Release 0.10.0                                                                    | —               |

## 0.11.0 — Differentiators: quality intelligence, supervised agents, AI assurance (M9)

| #   | Card       | Outcome                                                        | SRS                 |
| --- | ---------- | -------------------------------------------------------------- | ------------------- |
| 1   | #517       | Quality intelligence and ROI, exported to the client's BI (E8) | RSK-5, NFR-11       |
| 1a  | #532       | QAOps operating model in every generated framework             | EVC-7               |
| 1b  | #544       | Bottleneck analysis and optimisation suggestions               | PRF-1..4            |
| 2   | #518       | Supervised agent orchestration and quality workflow (E9)       | AGT-2, AGT-3, TRC-6 |
| 3   | #519       | AI assurance: LLM, RAG, agent and ML features (E10)            | DQA-5, DQA-6        |
| 4   | #114, #113 | Localization lens; Pact contracts                              | CAP-5, CAP-6        |
| 5   | #509       | Release 0.11.0                                                 | —                   |

## 0.12.0 — Tool parity breadth by demand, shift-right (new milestone)

| #   | Card                               | Outcome                                                                                                                                                                       | SRS          |
| --- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 1   | #499                               | NeoLoad, LoadRunner, BlazeMeter, Grafana Cloud k6 on the client's licence                                                                                                     | TPE-5        |
| 2   | #501–#507, #500, #202, #563        | API, mobile, security, a11y and visual, developer-test and BDD, virtualization, chaos, codeless tools — in demand order, each passing conformance                             | TPE-5, TPE-6 |
| 3   | #520, #203, #286, #562, #564, #549 | Shift-right: traffic replay, trace-based tests, synthetic monitoring exported to the client's platform, observability adapters (New Relic, Datadog, Dynatrace, OpenTelemetry) | OPS-4..6     |
| 4   | #523                               | Release 0.12.0                                                                                                                                                                | —            |

## 1.0.0 — Distribution and commercial launch (M6)

| #   | Card                | Outcome                                                               | SRS           |
| --- | ------------------- | --------------------------------------------------------------------- | ------------- |
| 1   | #492                | Protection review; owner chooses layers                               | DEL-3         |
| 2   | #491                | Editions enforced by the licence                                      | DEL-5         |
| 3   | #378                | Lock and licences active; client licences issued                      | DEL-2, DEL-3  |
| 4   | #59, #60 (proposed) | Upgrade awareness; continuous scanning of the IP                      | DEL-4         |
| 5   | #521                | SBOM, provenance, signatures, audit trail, per-client isolation (E13) | NFR-9, NFR-10 |
| 5a  | #548                | Rule packs for the standards not yet enforced                         | —             |
| 6   | #138                | Release 1.0.0; first paying client onboarded through the journey      | —             |

## After 1.0.0 (backlog, by value)

#48 GraphQL, gRPC, messaging, desktop · #287 compliance checks · #493 signed run records · #279 supervised AI adapter · #280, #282, #201 API negative and security testing · #204 ephemeral dependencies · #286 journeys as monitors.

## Owner decisions open

| Id   | Decision                                                      | Needed by                  |
| ---- | ------------------------------------------------------------- | -------------------------- |
| OD-1 | Prices for Assess, Framework editions, Enablement, Managed QA | 1.0.0                      |
| OD-2 | Protection layers after the #492 review                       | 1.0.0                      |
| OD-3 | Accept or drop proposed cards (marked 🟧 on the board)        | any time                   |
| OD-4 | Whether AWS (free plan) is used beyond what local tools cover | when a capability needs it |
