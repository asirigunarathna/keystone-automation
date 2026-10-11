# 7 · Plan

Releases in the order the work happens; within a release, cards run top to bottom. Every card cites SRS ids. The plan changes only when the owner's thinking changes: brainstorm first, then a new version of this product set.

![Roadmap](diagrams/roadmap.svg)

## 0.9.0 — Mobile, client onboarding, evidence (M4)

| #   | Card           | Outcome                                                                                | SRS                 |
| --- | -------------- | -------------------------------------------------------------------------------------- | ------------------- |
| 1   | #483, #496     | The product set and its versioned book govern every session                            | —                   |
| 2   | #484           | Keystone and generated frameworks pass SonarQube Cloud                                 | NFR-2, NFR-3, GEN-4 |
| 3   | #495           | Tool-parity engine contract specified (ADR 0019 accepted)                              | TPE-2               |
| 4   | #497           | Tool landscape catalogue: every recognised tool per branch, as peers                   | TPE-1               |
| 5   | #488           | Tracker adapters: GitHub, GitLab, Gitea, Redmine, Jira, Azure Boards, Linear           | ADP-3               |
| 6   | #485           | Defects traced both ways to cases, evidence and tickets                                | TRC-3               |
| 7   | #486           | Acme's real defects filed with evidence                                                | BTG-2               |
| 8   | #53, #27, #116 | Mobile proven on a free local Android emulator (forge-mobile, forge-shop-mobile)       | CAP-4, BTG-3        |
| 9   | #487           | Guided CLI builds a client profile, tools per branch from the catalogue                | GEN-2, NFR-6        |
| 10  | #261, #223     | Deploy-triggered demo from keystone-acme; local runner proof (owner runs two commands) | OPS-1, OPS-2        |
| 11  | #379           | Owner reviews the client guide and strategy documents                                  | —                   |
| 12  | #136           | Release 0.9.0                                                                          | —                   |

## 0.10.0 — Ecosystem assessment and tool parity: web and performance (M8)

| #   | Card     | Outcome                                                                           | SRS      |
| --- | -------- | --------------------------------------------------------------------------------- | -------- |
| 1   | #489     | `npx keystone assess`: as-is, to-be, route; detects the client's tools (ADR 0018) | ASM-1..6 |
| 2   | #490     | Code-quality and cloud discovery adapters                                         | ADP-4    |
| 3   | #72, #73 | Cypress, Selenium and WebdriverIO at parity P3                                    | TPE-3    |
| 4   | #498     | JMeter, Gatling, Locust, Artillery at parity with workload and SLA profiles       | TPE-4    |
| 5   | #499     | NeoLoad, LoadRunner, BlazeMeter, Grafana Cloud k6 driven on the client's licence  | TPE-5    |
| 6   | #508     | Release 0.10.0                                                                    | —        |

## 0.11.0 — Tool parity across every QA branch (M9)

| #   | Card       | Outcome                                                     | SRS          |
| --- | ---------- | ----------------------------------------------------------- | ------------ |
| 1   | #501, #200 | API tools at parity                                         | TPE-6        |
| 2   | #502       | Mobile tools at parity (Maestro, Espresso, XCUITest, Detox) | TPE-6        |
| 3   | #503       | Security tools: one findings model and gate                 | TPE-6        |
| 4   | #504       | Accessibility and visual tools at parity                    | TPE-5, TPE-6 |
| 5   | #505, #202 | Developer tests, BDD and mutation in the evidence           | TPE-6        |
| 6   | #506       | Service virtualization and test data                        | TPE-6        |
| 7   | #507       | Chaos and resilience tools                                  | TPE-6        |
| 8   | #500       | Codeless and commercial functional tools                    | TPE-5        |
| 9   | #203       | Results linked to the client's observability                | —            |
| 10  | #114, #113 | Localization lens; Pact contracts                           | CAP-5, CAP-6 |
| 11  | #509       | Release 0.11.0                                              | —            |

## 1.0.0 — Distribution and commercial launch (M6)

| #   | Card                | Outcome                                                          | SRS          |
| --- | ------------------- | ---------------------------------------------------------------- | ------------ |
| 1   | #492                | Protection review; owner chooses layers                          | DEL-3        |
| 2   | #491                | Editions enforced by the licence                                 | DEL-5        |
| 3   | #378                | Lock and licences active; client licences issued                 | DEL-2, DEL-3 |
| 4   | #59, #60 (proposed) | Upgrade awareness; continuous scanning of the IP                 | DEL-4        |
| 5   | #138                | Release 1.0.0; first paying client onboarded through the journey | —            |

## After 1.0.0 (backlog, by value)

#48 GraphQL, gRPC, messaging, desktop, AI evaluation · #287 compliance checks · #493 signed run records · #279 supervised AI adapter · #280, #282, #201 API negative and security testing · #204 ephemeral dependencies · #286 journeys as monitors.

## Owner decisions open

| Id   | Decision                                                      | Needed by                  |
| ---- | ------------------------------------------------------------- | -------------------------- |
| OD-1 | Prices for Assess, Framework editions, Enablement, Managed QA | 1.0.0                      |
| OD-2 | Protection layers after the #492 review                       | 1.0.0                      |
| OD-3 | Accept or drop proposed cards (marked 🟧 on the board)        | any time                   |
| OD-4 | Whether AWS (free plan) is used beyond what local tools cover | when a capability needs it |
