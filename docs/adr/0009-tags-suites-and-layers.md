# 0009 — Tags, suites and layers

- Status: accepted
- Date: 2026-10-08
- Amended 2026-10-09: `@op:<operationId>` added (additive) so API tests declare the operations they exercise (#75)
- Amended 2026-10-09: `@technique:<name>` and `@risk:<id>` added (additive, core 1.12.0) so cases show how they were designed and which product risk they mitigate (#383, rules DES-001, DES-010, STR-007)

## Context

Clients need smoke, sanity, feature, regression and end-to-end runs, API layers L0–L4, business domains and traceability to requirements and test cases. Copying tests into suites, or keeping lists of tests per suite, duplicates work and drifts. Free-form tags drift too: a typo silently drops a test out of a suite.

## Decision

- A test case is written once and **tagged** into every suite it belongs to. Suites are selections, never copies.
- The taxonomy lives in core (`src/core/tags.ts`, runner-neutral):

| Kind         | Tags                                                                                            | Rule                                                                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Suite        | `@smoke`, `@sanity`, `@regression`, `@e2e`, `@feature:<name>`                                   | At least one per client case                                                                                                              |
| Control      | `@quarantine`                                                                                   | Excluded from gates (sustainability)                                                                                                      |
| Layer        | `@layer:L0` … `@layer:L4`                                                                       | At most one                                                                                                                               |
| Domain       | `@domain:<name>`                                                                                | At most one; matches `domains/<name>` in the client                                                                                       |
| Traceability | `@req:<id>`, `@tc:<id>`, `@op:<operationId>`                                                    | Any number                                                                                                                                |
| Design       | `@technique:<name>` (specification, structure or experience family; list in `src/core/tags.ts`) | Required on cases in high-risk domains; a high-risk domain combines a specification- and an experience-based technique (`npm run design`) |
| Risk         | `@risk:<id>` (an id from the profile plan's risk register)                                      | Any number; every risk scoring 12 or more has a case                                                                                      |

- Names are kebab-case (`feature`, `domain`); ids start with a letter and may use letters, digits, `.`, `_`, `-`.
- Every client test runs through a guard composed into `@framework` (`src/runner/tag-guard.ts`): a case with an unknown, malformed or missing suite tag fails before its body runs, naming each problem (`TAG_INVALID`). Framework self-tests are not guarded.
- Which suites run on which trigger is the run policy's job (#80), not the tests'.

## Consequences

- One edit to a case updates every suite it is in; a typo fails loudly instead of shrinking a suite.
- Adding a tag kind is a minor core change (new prefix); renaming or removing one is breaking (ADR + major).
- Runners other than Playwright (#71) apply the same `assertValidTags` in their bridge.
