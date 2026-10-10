# Rule audit

Rules STR-012 and STR-013 (IEEE 730 process assurance, CMMI PPQA): conformance to the rule base is audited from evidence for every release, not asserted.

```sh
npm run ks -- init --profile clients/<client>/profile.json     # applicable rules (keystone.decisions.json)
npm run ks -- rules audit --client <client> --release <version> [--strict]
```

Each applicable `must` rule gets one status:

| Status         | Meaning                                                                                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| evidenced      | A release artefact passes: no planning gaps in `TEST-STRATEGY.md`, no findings in `reports/defects.md`, `reports/kpis.md` computed, gate not NO-GO, requirements passing, trends or flaky reports present. A failing artefact always wins over a passing one. |
| reviewed       | A person recorded the review for this release in `clients/<client>/reviews.json`.                                                                                                                                                                             |
| control        | Enforced in the pipeline (lint, scaffold, verify) with no per-release artefact; the auditor confirms the control ran.                                                                                                                                         |
| nonconformance | None of the above; it needs an owner and a due date.                                                                                                                                                                                                          |

The report (`reports/audit-<client>-<release>.md` and `.json`) ends with a sign-off block for the lead auditor and the QA owner. `--strict` exits 1 on any nonconformance, for use before a release.

Reviews for rules still enforced by people (the [automation backlog](rules.md#automation-backlog)):

```json
{
  "reviews": [
    {
      "rule": "DES-001",
      "release": "v1.4.0",
      "by": "QA lead",
      "date": "2026-10-09",
      "note": "Case review: techniques recorded on every new case"
    }
  ]
}
```
