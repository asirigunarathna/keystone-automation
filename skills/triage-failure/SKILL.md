---
name: triage-failure
description: Triage a failed Keystone run from its summary — cause, failing step, known fixes, issue bundle — and take the right next action without opening heavy reports.
metadata:
  version: '1.0.0'
  trust: reviewed
---

# Triaging a failed Keystone run

Use this when a run is red or a release gate says NO-GO or CONDITIONAL.

## Read, in this order (SUS-001)

1. `reports/summary.md`: each failure has a `cause:` line (environment, data, test, product, flaky), the failing step with expected vs actual, and a `known fix (n% match)` when one was recorded.
2. `reports/gate.md` (`npm run gate`) for the release verdict and its reasons.
3. `reports/issues/index.md`: one ready-to-file bundle per failure, with a reproduce command.
4. Only if the above cannot explain it: the trace (`npx playwright show-trace <path>` from the summary).

## Act on the cause

| Cause       | Next action                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| environment | Check the systems under test (`npm run sut:status`); rerun only after they are healthy. Not a product defect.                                    |
| data        | Make the case create its own unique data (`defineFactory`, `cleanup`); never reuse shared records (DAT-002).                                     |
| test        | Fix the case, ui object or flow; for missing elements run `npm run ui -- scan --client <c>` and review heal proposals (`npm run ui -- heal`).    |
| product     | File the issue bundle; if it will not be fixed before the release, register it in `known-failures.json` with bug, reviewer and expiry (DEF-002). |
| flaky       | Tag `@quarantine` with a linked issue and fix within two weeks; check `npm run flaky`.                                                           |

## Close the loop

When a failure is fixed, record how: `npm run failures -- learn --client <c> --failure <n> --fix "<what fixed it>"`, so the next similar failure shows the fix.

Never mark a failing case as skipped to make a run green.
