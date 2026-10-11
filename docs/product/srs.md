# Keystone — software requirements specification

Structure after ISO/IEC/IEEE 29148. Each requirement has an id, a statement, its status in the code today and the cards that carry it. Status: **Built** (in a release, proven), **Partial** (built, part missing or not proven live), **Missing** (not built). The gap analysis ([gap-analysis.md](gap-analysis.md)) and the plan ([plan.md](plan.md)) are derived from this table; cards cite requirement ids.

## 1. Purpose and scope

Keystone is the owner's quality-engineering IP: a protected library (`@keystone/runtime`) with a QA engine, capability modules and integration adapters; a generator that produces a client-owned test framework on that library; and the tools to assess, deliver, operate and evolve it. Out of scope: hosting clients' systems, selling third-party tools, calling AI models from Keystone itself (ADR 0011).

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
| GEN-2 | A guided CLI builds the profile step by step: client, products and systems, environments, domains and risks, QA branches by need and want, tools per category (open source first), CI, secrets, trackers, plan — with defaults and validation, no JSON editing | Missing | #487             |
| GEN-3 | A product portfolio (several products, one framework), each product's systems prefixed per client convention                                                                                                                                                   | Built   | #472             |
| GEN-4 | Every generated framework passes its own gates and SonarQube Cloud on first push (no committed credentials, no `npx` in CI)                                                                                                                                    | Partial | #484             |
| GEN-5 | Packs, scaffolds and handover kit per domain; large APIs scaffold on request                                                                                                                                                                                   | Built   | #360, #399, #465 |

### Assessment (ASM)

| Id    | Requirement                                                                                                                                          | Status  | Cards      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------- |
| ASM-1 | Read the client's tickets (epics, stories, tasks, bugs) from their tracker: Jira, Azure Boards, GitHub, GitLab, Linear, Gitea                        | Missing | #489, #488 |
| ASM-2 | Read the client's code bases: products (languages, frameworks, APIs and specs), existing tests and tools, CI, infrastructure as code and cloud       | Missing | #489       |
| ASM-3 | Detect missing integrations and give guided CLI steps to connect each                                                                                | Missing | #489       |
| ASM-4 | Report as-is, to-be and the route for total QA/QE: scored dimensions (docs/engagement/assessment.md), risks, standards, cost; Markdown, HTML and PDF | Missing | #489       |
| ASM-5 | The report seeds the profile (GEN-2) and the plan; re-runs show progress over time                                                                   | Missing | #489       |
| ASM-6 | Deterministic: rules and parsers, no model; an AI summary only through a client-enabled adapter                                                      | Missing | #489       |

### QA engine (ENG)

| Id    | Requirement                                                                                  | Status | Cards            |
| ----- | -------------------------------------------------------------------------------------------- | ------ | ---------------- |
| ENG-1 | Rule base from the four books and the standards, with automation coverage and audits         | Built  | #380, #386, #392 |
| ENG-2 | KPI catalogue (book metrics + DORA, SLO, coverage, mutation…) computed from runs and records | Built  | #391, #396       |
| ENG-3 | Test design check (techniques, risks), strict mode in CI, judged on the whole suite          | Built  | #383, #478       |
| ENG-4 | Release gate GO / CONDITIONAL / NO-GO with reasons                                           | Built  | #276, #421       |
| ENG-5 | Environment drift and secret sync                                                            | Built  | #263, #474       |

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

### Adapters (ADP)

| Id    | Requirement                                                                                                  | Status  | Cards                |
| ----- | ------------------------------------------------------------------------------------------------------------ | ------- | -------------------- |
| ADP-1 | Every category keeps a built open-source or free option (ratchet)                                            | Built   | #461                 |
| ADP-2 | CI, secrets, notifications, test management, mailboxes, data sources, device clouds                          | Built   | M7                   |
| ADP-3 | Trackers: read tickets, file and update defects (Jira, Azure Boards, GitHub, GitLab, Linear, Gitea, Redmine) | Missing | #488                 |
| ADP-4 | Code-quality platforms (SonarQube) and cloud discovery (AWS, Azure, GCP, Terraform/OpenTofu, Kubernetes)     | Missing | #490                 |
| ADP-5 | Bridges for existing suites (Cypress, Selenium, Postman, Gherkin)                                            | Missing | #72, #73, #200, #202 |

### Traceability and evidence (TRC)

| Id    | Requirement                                                                                                                                | Status  | Cards |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ----- |
| TRC-1 | Requirement ↔ case ↔ outcome traceability                                                                                                  | Built   | #104  |
| TRC-2 | Evidence per failed case (steps, request/response, trace, screenshot) in a defect bundle                                                   | Built   | #29   |
| TRC-3 | Defects trace both ways: defect ↔ cases that reproduce it ↔ latest evidence ↔ tracker ticket; fixed defects are re-verified by their cases | Missing | #485  |
| TRC-4 | Results mirror to the client's test management tool                                                                                        | Built   | #117  |

### Delivery and protection (DEL)

| Id    | Requirement                                                                                                                                                                | Status                  | Cards      |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---------- |
| DEL-1 | Versioned deliveries per client, recorded and tagged                                                                                                                       | Built                   | #364       |
| DEL-2 | Per-client offline licence, warn then stop, term ≤ 12 months                                                                                                               | Built (activates 1.0.0) | #378       |
| DEL-3 | Locked build (minified, no source maps); further hardening reviewed with honest limits (code on a client machine can be read; the goal is cost and law, not impossibility) | Partial                 | #378, #492 |
| DEL-4 | Clients see when they fall behind and what an upgrade changes                                                                                                              | Missing                 | #59        |
| DEL-5 | Commercial editions select packs, modules and rule sets from the licence                                                                                                   | Missing                 | #491       |

### Operation (OPS)

| Id    | Requirement                                                                           | Status  | Cards |
| ----- | ------------------------------------------------------------------------------------- | ------- | ----- |
| OPS-1 | Local-first execution; hosted CI only for shared gates; local GitHub runner on demand | Partial | #223  |
| OPS-2 | Deploy-triggered verification from the client's pipelines and GitOps                  | Partial | #261  |
| OPS-3 | Client coding agents with read-only MCP, drafts reviewed before they run              | Built   | #46   |

### Battleground (BTG)

| Id    | Requirement                                                                                          | Status                  | Cards      |
| ----- | ---------------------------------------------------------------------------------------------------- | ----------------------- | ---------- |
| BTG-1 | Acme / keystone-acme / acme-forge run every released capability on real systems (forge-* products)   | Built (web, API, Forge) | #472       |
| BTG-2 | Real defects of acme-forge systems are filed in a tracker with evidence and traced both ways (TRC-3) | Missing                 | #486, #485 |
| BTG-3 | forge-mobile and forge-shop-mobile run on a free local emulator                                      | Missing                 | #27, #53   |

## 4. Non-functional requirements

| Id    | Requirement                                                                                           | Status         | Cards      |
| ----- | ----------------------------------------------------------------------------------------------------- | -------------- | ---------- |
| NFR-1 | Deterministic: same inputs, same decisions; no model calls in core, modules, generators, CI or gates  | Built          | ADR 0011   |
| NFR-2 | Security: no credentials in code or config; least-privilege tokens; secrets from vaults; TLS verified | Partial        | #484       |
| NFR-3 | Code quality: Keystone and generated frameworks pass SonarQube Cloud quality gates                    | Missing        | #484       |
| NFR-4 | Cost: no paid plans or owner cards; free tiers stay free plans; local-first                           | Built (policy) | memory     |
| NFR-5 | Compatibility: core changes additive; clients upgrade without rewrites                                | Built          | ADR 0006   |
| NFR-6 | Usability: every client task is one CLI command or one guided flow, with plain-language output        | Partial        | GEN-2, ASM |
| NFR-7 | Portability: macOS, Linux, Windows; Docker-compatible runtimes; GitHub, GitLab, Jenkins, Azure, Gitea | Partial        | —          |
| NFR-8 | Evidence retention and audit: runs and evidence kept per policy; Regulated edition signs run records  | Missing        | #493       |

## 5. Constraints

Playwright + TypeScript runtime (ADR 0003, tool-neutral through bridges, ADR 0014); owner identity on every commit; card per piece of work; releases dev → stage → main with gates; no AI attribution anywhere.
