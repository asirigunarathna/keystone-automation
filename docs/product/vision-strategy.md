# Keystone — vision, objectives and strategy

The owner's direction, consolidated from every decision since the project started (October 2026). This is the source of truth for what Keystone is and why; work follows it until the owner changes the thinking, and then this file changes first.

## Vision

**Keystone is the owner's quality-engineering IP: one brain, many tentacles.** A single, protected library holds everything that matters about software quality — the practice from Spillner's _Software Testing Foundations_ and Rex Black's _Advanced Software Testing_ (Test Analyst, Test Manager, Technical Test Analyst), modernised for agile and agentic delivery, and the standards clients are held to. Around it, adapters reach every tool, stack and ecosystem a client might use (the octopus). Each client receives a framework built for them by Keystone, on that library, and owns it; Keystone stays the brain inside it.

## Mission

Take the complication out of quality for the client. A client with tangled QA and QE needs gets one framework that tells them where they are, where they should be and how to get there, and then does the work — and Keystone takes responsibility for assuring it.

## Objectives

1. **Generate, don't hand-build.** A client framework is produced by Keystone from the client's needs and wants, step by step through a guided CLI, simple and straightforward.
2. **Read the client's world.** The framework scans the client's ecosystem — tickets (epics, stories, tasks, bugs), code (products, tests, configuration, CI, cloud infrastructure) and integrations — and reports the gap: as-is, to-be, and the route.
3. **Cover the whole QA domain.** Functional and non-functional, every test type and level, every leading tool: open source, free and commercial, with an open-source or free option in every category (ADR 0017).
4. **Protect the IP.** Clients run the library; they never get its source. Licences are per client and term (ADR 0016); the build is locked; contracts make copying unlawful.
5. **Assure, with evidence.** Every result is traceable both ways: requirement ↔ case ↔ run ↔ evidence ↔ defect ↔ ticket.
6. **Prove it on a battleground first.** Acme (client), keystone-acme (its framework) and acme-forge (its product portfolio, every product prefixed `forge-`) exercise every capability on real, buggy systems before any paying client sees it.
7. **Cost nothing to start.** Local-first execution, free and open-source defaults, no surprise bills — for clients and for the owner (no paid plans, no owner cards).

## Principles (binding)

| Principle                     | Meaning                                                                                                                 | Recorded in              |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| One core, never forked        | Backward-compatible core contract; capabilities are modules, integrations are adapters                                  | ADR 0001, 0004, 0006     |
| Deterministic by default      | Rules, scripts and people decide; AI only as a client opt-in adapter, read-only by default; Keystone calls no model     | ADR 0011                 |
| Practice from the books       | The rule engine is sourced from the four books and the standards, not exam wording                                      | `rules/`, docs/rules.md  |
| Open source and free first    | Every category keeps a built free option; defaults cost nothing                                                         | ADR 0017                 |
| Clients own their framework   | Generated once, theirs afterwards; Keystone is a licensed dependency they upgrade                                       | ADR 0015                 |
| Honest protection             | Code on a client machine can be inspected; Keystone is "protected", never "cannot be decompiled"; layers make it costly | ADR 0016                 |
| Local first, no surprise cost | Heavy runs on the owner's machine or the client's; hosted minutes only for shared gates; never upgrade a free plan      | ADR 0010, sustainability |
| Evidence or it didn't happen  | Every claim (pass, fail, coverage, KPI) points to its evidence                                                          | test-architecture        |
| Quality of the IP itself      | Keystone and every generated framework pass their own gates and SonarQube Cloud                                         | this document            |

## Strategy

1. **Engine first, then reach.** The QA engine (rules, KPIs, design checks, gates) is the differentiator; adapters multiply its reach.
2. **Battleground before market.** Every capability lands in Acme and is proven on acme-forge systems with real defects; findings feed the backlog.
3. **Productise the engagement.** Assessment → generation → delivery → adoption → operation → renewal becomes one product journey ([product-journey.md](product-journey.md)), mostly automated.
4. **Sell outcomes in editions.** Commercial offerings package the same library at different scopes ([portfolio.md](portfolio.md)).
5. **Stay standards-aligned.** ISO/IEC/IEEE 29119, ISO/IEC 25010, IEEE 730/1012, regulated-industry rules (FDA, IEC 62304, ISO 26262, DO-178C, PCI DSS, GDPR, HIPAA) are already rules; reports cite them, which is what auditors and regulated clients buy.

## Market and forecast (October 2026)

- **Size:** automation testing is estimated at roughly USD 24–40 billion in 2026, growing 14–17% a year ([IMARC](https://www.imarcgroup.com/automation-testing-market-statistics), [Fortune via secondary summary](https://macaubusiness.com/automation-testing-market-gains-momentum-at-14-64-cagr-as-ai-and-devops-redefine-software-quality/)); software testing and QA services around USD 50–62 billion, growing 11–13% ([Research and Markets](https://www.researchandmarkets.com/reports/6243803/software-testing-qa-services-market-outlook), [Technavio](https://www.technavio.com/report/software-testing-services-market-share-industry-analysis)). AI-enabled testing is the fastest segment (about 18% a year, from a small base). Estimates vary by publisher; use the ranges.
- **Where demand is going:** AI-first quality engineering and agentic test generation and repair; shift-left and shift-right converging (QAOps); managed and outcome-based QA services; multi-framework automation; regulated industries needing audit-ready evidence ([ThinkSys QA trends 2026](https://thinksys.com/qa-testing/qa-trends-report-2026/), [State of test automation 2026](https://testdino.com/blog/state-of-automation)).
- **Keystone's position:** most vendors sell a tool (one framework, one cloud) or hours (consultancy). Keystone sells a **generated, client-owned framework with a protected QA brain**: tool-neutral, open-source-first, deterministic and audit-ready, with AI as the client's opt-in. That is a defensible gap between tool vendors and service houses.
- **Forecast for the plan:** expect clients to ask for (1) AI agents that write and heal tests under governance — Keystone already supports client agents with drafts and gates; (2) evidence for regulators — rules and traceability; (3) cost control — local-first and free defaults; (4) assessment of their current state before buying — the ecosystem scan becomes the sales entry point.

## Roles

- **Owner:** IP, direction, commercial decisions, approvals (releases, risk acceptance, accounts).
- **Keystone (agents and scripts):** builds, tests, releases and operates under the work policy (`docs/work-policy.md`), from this document and the SRS.
- **Clients:** own their generated framework; run it; renew their licence.
