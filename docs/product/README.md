# Keystone product book

**Version 1.1.2 · 2026-10-11**

The owner's vision, offering, requirements and plan, each stated once. **Every session starts here after the roadmap**; work that does not trace to this set is either a new idea for the owner (a `proposed` card) or a change of thinking (brainstorm with the owner, then a new version of this set).

| Chapter                                       | Answers                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1 · [Vision and strategy](vision-strategy.md) | Why Keystone exists, objectives, principles, strategy, the Acme battleground, the market |
| 2 · [Capabilities](capabilities.md)           | How it fits together, tool parity, every QA/QE branch and tool, coverage by level        |
| 3 · [Portfolio](portfolio.md)                 | What is sold: offerings and editions                                                     |
| 4 · [Product journey](product-journey.md)     | The client's path and the owner's loop                                                   |
| 5 · [SRS](srs.md)                             | Numbered requirements with status and cards                                              |
| 6 · [Gap analysis](gap-analysis.md)           | What is missing or deviates, and how it is resolved                                      |
| 7 · [Expansion](expansion.md)                 | Proposals judged by value, reuse, architecture, effort, risk, acceptance and ROI         |
| 8 · [Plan](plan.md)                           | Releases, card order, owner decisions                                                    |

## The book (PDF)

`npm run product:book` renders these chapters, with the diagrams in `diagrams/`, into `keystone-product-book.pdf` and redraws the requirement-status chart from the SRS. The version above is printed on the cover; bump it whenever the thinking changes (major: direction, minor: new chapter content, patch: corrections).

## Version history

| Version | Date       | Change                                                                                                                                                                                                                                                  |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.2   | 2026-10-11 | Landscape generated from `catalogue/landscape.json`; parity levels measured by the conformance suite (#495, #497); SonarQube clean (#484)                                                                                                               |
| 1.1.1   | 2026-10-11 | Expansion direction approved (OD-5): proposals accepted into 0.10.0–0.12.0 and 1.0.0; milestone M10 and release #523                                                                                                                                    |
| 1.1.0   | 2026-10-11 | Data, BI and AI assurance; agentic QA tools; shift-left to shift-right coverage; practices Keystone carries; expansion assessment (13 proposals, external review judged); requirements DQA, RSK, AGT, TPE-7, NFR-9..12; proposed 0.10.0–0.12.0 sequence |
| 1.0.0   | 2026-10-11 | First consolidated book: tool parity (ADR 0019) — every recognised tool a peer, best ideas carved into the engine; full QA/QE landscape; releases 0.10.0 and 0.11.0 re-planned around parity                                                            |
| 0.1.0   | 2026-10-11 | Product set created: vision, portfolio, SRS, journey, gap analysis, plan (#483)                                                                                                                                                                         |
