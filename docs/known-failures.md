# Known failures

Rule DEF-002: known defects skip nothing silently. A registered case still runs, as an **expected failure** with its bug linked; when the defect is fixed the case turns red with "remove its entry", so red always means something changed.

## The registry: `clients/<client>/known-failures.json`

```json
{
  "failures": [
    {
      "case": "orders › pays with a saved card",
      "contains": false,
      "envs": ["qa"],
      "bug": "ORD-42",
      "reason": "Payment sandbox rejects saved cards",
      "reviewedBy": "QA lead",
      "expires": "2026-12-31"
    }
  ]
}
```

- `case` matches the test title path (`describe › title`) exactly, or as a substring with `"contains": true`.
- `envs` lists environments, or `["*"]`.
- After `expires` the entry stops applying, which forces a review; `"enabled": false` parks it.
- The run summary lists every known failure that ran, with its bug.

## Candidates

`npm run known-failures -- --client <name>` turns cases that failed in at least 2 of the last 10 runs into **disabled** entries in `known-failures.candidates.json`. A person confirms each defect, adds the bug link and moves it into `known-failures.json`.

## Triage: cause and known fixes

Every failure in `summary.md` carries a `cause:` line (#277) from ordered, deterministic rules: **environment** (unreachable service, 502/503/504, missing tooling), **data** (409, duplicates), **test** (ambiguous or missing locators, test code errors), **product** (server errors, contract breaks, assertions, budgets), **flaky** (passed on retry) or **unknown**.

When a failure is fixed, record how, so the next similar failure shows it (#278):

```sh
npm run failures -- learn --client <c> --failure 1 --fix "Inventory stub not started: run npm run sut:up first"
```

Fixes live in `clients/<c>/failure-kb.json` (reviewed like code; error text redacted when stored). A later failure with a similar signature (numbers, ids, quoted values and URLs ignored) shows `known fix (86% match): …`; below 60% nothing is suggested.
