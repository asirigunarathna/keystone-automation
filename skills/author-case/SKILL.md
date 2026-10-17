---
name: author-case
description: Write or change a Keystone test case the way the framework expects — domain layout, flows, tags, steps, factories and locators — so it passes the gates first time.
metadata:
  version: '1.1.0'
  trust: reviewed
---

# Authoring a Keystone test case

Use this when asked to add or change a test in a Keystone client workspace (`clients/<client>/`).

## Where things go (AUT-001)

| What                            | Where                                                                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locators for a screen           | `domains/<domain>/ui/` — a `*.screen.json` definition, generated with `npm run ui -- gen --client <client>`; business actions in the `*.page.ts` wrapper |
| Business actions across screens | `domains/<domain>/flows/`                                                                                                                                |
| API calls and contracts         | `domains/<domain>/api/` — generated with `npm run api:client` when the API has OpenAPI (LAY-003)                                                         |
| Test data                       | `domains/<domain>/data/` — `defineFactory` from `@framework`, synthetic values only (DAT-001)                                                            |
| The case                        | `domains/<domain>/tests/web/` or `tests/api/`, calling flows only                                                                                        |

Import only from `@framework`. Locators live in ui objects only, and tests never call ui objects or locators directly (AUT-003); lint rejects it.

## Writing the case

1. Tag it: one suite tag (`@smoke`, `@sanity`, `@regression`, `@e2e`, `@monitor` for read-only production journeys), plus `@domain:<d>`, and `@req:<id>` / `@tc:<id>` when the work item has them. Unknown tags fail the run.
2. Write steps with expected results: `await step('Then the order is confirmed', 'status shows Confirmed', () => …)`.
3. Assert observable outcomes with web-first assertions; wait on state, never on time (AUT-004); never a literal compared with itself (TQA-001).
4. Create the data the case needs and remove it: `cleanup.add(label, undo)`.
5. Prefer locators by test id, then role and name (AUT-002); never XPath or positions.

## Writing it test first

When the case comes before the code (TDD, BDD or ATDD; in AI-DLC the `keystone-qe-test-design` stage):

1. Make the acceptance criterion decidable first: a measure, a state, an observable result; ask when it is vague (REQ-001, REQ-004).
2. Tag `@req:<id>` and `@ac:<id>/AC-<n>` so the trace runs both ways (REQ-009).
3. Shape its data from the product's real types, schema or OpenAPI spec; an error-path value starts valid and changes one field (DAT-007).
4. Run it and keep the failing output: it must fail because the behaviour is missing, not because the case is broken (TQA-009).
5. When the code is in, make it pass by fixing the code. Never loosen the assertion, threshold or coverage to make it pass (TQA-008).
6. Changing existing behaviour: record the existing suites' baseline before the change and compare after (FUN-010).

## Before you hand it over

- `npm run verify` passes.
- Run the case alone: `npx playwright test -g "<title>"`, then read `reports/summary.md`, not the HTML report.
- A defect in the product is not a reason to skip: register it in `known-failures.json` (DEF-002).

The worked example is `example.spec.ts`.
