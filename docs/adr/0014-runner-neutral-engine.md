# 0014 — Runner-neutral engine with runner bridges

- Status: accepted
- Amended by: [ADR 0019](0019-tool-parity-carved-engine.md) — tools are peers; this choice is a recommendation for new work
- Date: 2026-10-09

## Context

Clients run Playwright, Cypress, Selenium/WebdriverIO, k6, JMeter and more. Keystone must give them the same results, gates, traceability and adapters without forcing a rewrite, while keeping Playwright as the default for new work (ADR 0003).

## Decision

The **core is runner-neutral**: configuration, module lifecycle, results model, ports and adapters, run lifecycle, tags and run policy, rules, known failures, failure triage, budgets. Nothing in it starts a browser or a test.

A **runner bridge** connects one runner to the core through one contract:

1. `openRun(config)` → `run.start()` when the runner starts.
2. For every finished case, `run.recordCase(suite, case)` with a `CaseResult` (status, duration, retries, error, steps with expected/actual, metrics, artifacts, tags → requirement and test case ids).
3. `run.finish(status)` → adapters (reporters, notifiers, CI) run, isolated from each other.

Bridges by depth:

| Bridge          | How                                                                                  | Today                                                                |
| --------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Native          | in-process reporter of the runner (`src/runner/playwright-reporter.ts`)              | Playwright                                                           |
| Results import  | `npm run import:results` converts the runner's output (JUnit, k6, ZAP) after the run | Cypress, Selenium/WebdriverIO, JMeter, Newman, pytest, Jest, k6, ZAP |
| Native, planned | a Cypress plugin (#72) and a WebdriverIO reporter (#73) calling the same contract    | —                                                                    |

## Capability matrix

| Capability                         | Playwright (native) | Imported runners (JUnit) | k6 / ZAP (import) |
| ---------------------------------- | ------------------- | ------------------------ | ----------------- |
| Counts, failures, summary, gate    | yes                 | yes                      | yes               |
| Tags, run policy selection         | yes                 | runner's own selection   | —                 |
| Steps with expected vs actual      | yes                 | no (JUnit has no steps)  | —                 |
| Requirement traceability           | yes (`@req`, `@tc`) | —                        | —                 |
| Metrics with budgets               | yes                 | —                        | yes               |
| Lenses, healing, network control   | yes                 | —                        | —                 |
| Issue bundles, triage, known fixes | yes                 | failures only            | failures only     |

## Consequences

- New capabilities land in the core or in modules with a runner-neutral contract first; runner-specific code stays in bridges and module fixtures.
- Clients keep their runner on day one through import and gain depth when a native bridge exists for it.
- The Playwright bridge already implements the contract (it uses `openRun`, `recordCase`, `finish`); it is the reference for #72 and #73.
