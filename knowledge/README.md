# Knowledge intake and cleansing

`knowledge/` is the evidence and review queue, not an approved knowledge category. Captured sources and proposals remain untrusted until the owner records a decision.

## Destinations

| Candidate                                           | Canonical home                                                                              | Test for placement                                                                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| QA/QE rule of thumb                                 | [`../rules/`](../rules/)                                                                    | Sourced in software QA/QE practice, books, or standards; written as a principle Keystone can apply or enforce                            |
| Tool-, stack-, or domain-exclusive practice         | [`../best-practices/`](../best-practices/README.md)                                         | Depends on that specific context and does not transfer without changing its meaning                                                      |
| Reusable method or agent workflow                   | [`../skills/`](../skills/README.md)                                                         | The underlying task or method applies across tools; a skill may link to context-specific implementation notes                            |
| Product direction or requirement                    | [`../skills/keystone-product/references/`](../skills/keystone-product/references/README.md) | Fits the owner-approved value proposition, objectives, strategy, maturity and plan; requires an explicit owner decision                  |
| Factual structured record                           | [`../catalogue/`](../catalogue/)                                                            | An inventory, definition, mapping, status, formula, or other data consumed by scripts; selection heuristics need separate classification |
| Work to implement or investigate                    | Keystone board                                                                              | A gap, adapter, validation, or research outcome that needs tracked work                                                                  |
| Duplicate, rejected, deferred, or unsupported claim | Review disposition                                                                          | Preserve provenance and the reason; do not present it as accepted knowledge                                                              |

Standards and KPI definitions are QA/QE reference data in `catalogue/`; rules cite standards and link the KPIs they govern. Do not copy their complete definitions into rule prose. Tool and integration inventories stay structured data, while tool-selection heuristics are reviewed as rules or best practices.

## Required review lifecycle

1. **Capture:** preserve source identity, capture time, content hash, and whether capture succeeded. Failed capture must not be analysed as empty content.
2. **Extract:** split material into claims with short citations or excerpts. A term match is only a search aid, never evidence of novelty, approval, or disposition.
3. **Classify:** identify a proposed destination from the table above, or mark duplicate/reject/defer/needs-evidence.
4. **Compare:** show supporting source quality and freshness, relevant product/SRS fit, maturity, plan position, and overlaps or conflicts with existing canonical material.
5. **Decide:** the owner records accept, reject, defer, or duplicate for each claim. Record the decision, date and reason explicitly; a whole-source decision is not a substitute for unresolved claim decisions. Mark a source `partial` while any claims remain pending. No automatic promotion.
6. **Promote:** update exactly one canonical source, retain the source and decision link, update derived views, and run the relevant validation.

Owner review records belong in `knowledge/reviews/`. They must clearly distinguish proposed dispositions from decisions the owner has made. Source records use `reviewStatus` (`pending`, `partial`, or `decided`) and `disposition`; candidate entries can carry their own disposition so unresolved evidence is not hidden by a source-level decision.

`knowledge/proposals/` is the active decision queue. Once a proposal is accepted, rejected, deferred, or marked duplicate, move its reviewed analysis to `knowledge/reviews/` and retain the source record; do not leave decided items looking pending or duplicate approved content there.

## Current intake limits

`npm run knowledge -- add` currently captures web pages, local text/Markdown/HTML/caption files, YouTube published captions, and exported chat JSON. It does not ingest repositories, video itself, PDF/Word directly, or arbitrary media. Export text first where supported. Source records retain a content hash, word count, lexical matches, and limited excerpts rather than the full captured text; historical records without excerpts cannot support a full claim-level review. Intake currently performs deterministic vocabulary matching; it does not establish source authority, classify claims, assess strategy alignment, or record owner dispositions. The proposal output must not be mistaken for a completed cleanse.
