# Keystone product book

**Version 1.6.0 · 2026-10-12**

The owner's vision, offering, requirements and plan, each stated once. **Every session starts here after the roadmap**; work that does not trace to this set is either a new idea for the owner (a `proposed` card) or a change of thinking (brainstorm with the owner, then a new version of this set).

| Chapter                                       | Answers                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1 · [Vision and strategy](vision-strategy.md) | Why Keystone exists, objectives, principles, strategy, the Acme battleground, the market               |
| 2 · [Capabilities](capabilities.md)           | How it fits together, tool parity, every QA/QE branch and tool, coverage by level                      |
| 3 · [Portfolio](portfolio.md)                 | What is sold: offerings and editions                                                                   |
| 4 · [Product journey](product-journey.md)     | The client's path and the owner's loop                                                                 |
| 5 · [QAOps](qaops.md)                         | Quality as an operation: the trigger, execute, report, learn loop, practices, roles, metrics, adoption |
| 6 · [SRS](srs.md)                             | Numbered requirements with status and cards                                                            |
| 7 · [Gap analysis](gap-analysis.md)           | What is missing or deviates, and how it is resolved                                                    |
| 8 · [Expansion](expansion.md)                 | Proposals judged by value, reuse, architecture, effort, risk, acceptance and ROI                       |
| 9 · [Plan](plan.md)                           | Releases, card order, owner decisions                                                                  |

## The book (PDF)

`npm run product:book` renders these chapters, with the diagrams in `diagrams/` (drawn by `diagrams/diagrams.py`), into `keystone-product-book-v<version>.pdf` (the current version, its number in the file name), validates the result (no leaked markup or placeholders, every chapter and diagram present) and archives it as `versions/keystone-product-book-v<version>.pdf`. A published version is never rewritten: `versions/index.json` fingerprints each one, and `npm run verify` fails when the content changes under the same number. Every change to these chapters therefore comes with a new version and a history row (major: direction, minor: new content, patch: corrections), and the book opens with what changed.

## The sales brochure

The client-facing brochure lives in [docs/marketing](../marketing/README.md) with its own version and history (`npm run brochure`). It shows only what a client can buy today, from the editions' **Today** column.

## Version history

| Version | Date       | Change                                                                                                                                                                                                                                                                                                             |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.6.0   | 2026-10-12 | Strategy positioning: rigour inside the box, reach outside it; the level, type and technique catalogue with standards and governing rules; client dashboards show both halves with evidence; decide in Keystone 360                                                                                                |
| 1.5.2   | 2026-10-12 | Keystone 360 holds the whole product set (scorecard against targets, plan and forecast, requirements and proof, rules and standards, capabilities and tools, SDLC stacks, KPIs, market, documents, delivery); the client dashboard opens on health per product                                                     |
| 1.5.1   | 2026-10-11 | Live interactive dashboards in Metabase over a local insights store: Keystone 360 and Acme's forge portfolio, drill-through by product and domain (EVC-10, EVC-11 Partial)                                                                                                                                         |
| 1.5.0   | 2026-10-11 | NFR bottleneck analysis and optimisation suggestions from graph to code, API and database (#544; profiling and database-analysis branches in the landscape; SRS PRF-1..4); editions show what is available today; the client-facing sales brochure is published beside the book (docs/marketing, its own versions) |
| 1.4.0   | 2026-10-11 | Dashboards: Keystone 360 (built, #542) and the client evidence center view, one engine; observability adapters (New Relic, Datadog, Dynatrace, OpenTelemetry, #203) and synthetic monitoring exporters (Checkly, New Relic, Grafana, Datadog, #286); synthetic monitoring branch in the landscape                  |
| 1.3.2   | 2026-10-11 | Every Built or Partial requirement is now proven by named, passing tests (46 of 46; #536); defects filed live on Acme's Forge (#486): ACME-1..10, two found new                                                                                                                                                    |
| 1.3.1   | 2026-10-11 | Defects traced both ways built (#485, TRC-3 Partial until Acme's defects are filed with #486); the current book's file name carries its version                                                                                                                                                                    |
| 1.3.0   | 2026-10-11 | Requirement verification: evidence-backed verdicts per requirement and acceptance criterion, Keystone's own SRS computed (#535, #536); market and domain intelligence (#537); traceability tools in the landscape (validated: unverifiable names left out); external reviews recorded through knowledge intake     |
| 1.2.1   | 2026-10-11 | First knowledge intake applied (#531): seven QAOps sources recorded in knowledge/; secret detection (Gitleaks, TruffleHog, GitGuardian), dependency scanning, penetration testing, ephemeral environments and smoke build verification added                                                                       |
| 1.2.0   | 2026-10-11 | New chapter QAOps (seven sources mapped to Keystone); evidence center and the no-client-data position; knowledge intake; tracker adapters built (#488); book version control: archive of every version, validation, what-changed page; generator markers no longer leak into the PDF                               |
| 1.1.2   | 2026-10-11 | Landscape generated from `catalogue/landscape.json`; parity levels measured by the conformance suite (#495, #497); SonarQube clean (#484)                                                                                                                                                                          |
| 1.1.1   | 2026-10-11 | Expansion direction approved (OD-5): proposals accepted into 0.10.0–0.12.0 and 1.0.0; milestone M10 and release #523                                                                                                                                                                                               |
| 1.1.0   | 2026-10-11 | Data, BI and AI assurance; agentic QA tools; shift-left to shift-right coverage; practices Keystone carries; expansion assessment (13 proposals, external review judged); requirements DQA, RSK, AGT, TPE-7, NFR-9..12; proposed 0.10.0–0.12.0 sequence                                                            |
| 1.0.0   | 2026-10-11 | First consolidated book: tool parity (ADR 0019) — every recognised tool a peer, best ideas carved into the engine; full QA/QE landscape; releases 0.10.0 and 0.11.0 re-planned around parity                                                                                                                       |
| 0.1.0   | 2026-10-11 | Product set created: vision, portfolio, SRS, journey, gap analysis, plan (#483)                                                                                                                                                                                                                                    |
