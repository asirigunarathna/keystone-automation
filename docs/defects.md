# Defect records

Rules DEF-006 to DEF-008: every defect follows one lifecycle, carries severity and priority separately, and records its root cause and phases when it closes. Keystone checks the records; the client's tracker stays the system of record.

## Records: `clients/<client>/defects.json`

Keep records in `defects.json`, or export them from the tracker (Jira, Azure Boards, GitHub Issues) mapped to the same fields:

| Field                     | Values                                                                                       | Rule                        |
| ------------------------- | -------------------------------------------------------------------------------------------- | --------------------------- |
| `id`, `title`, `opened`   | tracker key, summary, `YYYY-MM-DD`                                                           | —                           |
| `state`                   | new, open, deferred, rejected, fixed, confirmed, closed                                      | DEF-006                     |
| `owner`                   | person or role owning the current state                                                      | DEF-006                     |
| `reason`                  | why it was rejected or deferred                                                              | DEF-006                     |
| `closed`, `reopened`      | close date; times reopened                                                                   | DEF-006                     |
| `severity`                | critical, high, medium, low (set by testing)                                                 | DEF-007                     |
| `priority`                | p1–p4 (set by the business in triage)                                                        | DEF-007                     |
| `foundIn`, `introducedIn` | requirements, design, code, unit-test, integration-test, system-test, acceptance, production | DEF-008                     |
| `rootCause`               | requirements, design, code, configuration, data, environment, test, third-party              | DEF-008                     |
| `review`                  | link to the blameless review of an escaped high or critical defect                           | DEF-008                     |
| `reportedBy`              | customer, monitoring, testing, support (who found a production defect first)                 | customer-reported share KPI |

## Check

```sh
npm run defects -- --client <name> [--file <export.json>] [--strict]
```

Writes `reports/defects.md` with counts by state and severity and every finding against its rule; `--strict` exits 1 on any finding, for use in a release gate. Issue bundles (`reports/issues/`) include a starter record with a suggested severity and the phase found.

The same records feed the defect KPIs in the [KPI catalogue](kpis.md): defect detection percentage, phase containment, rejection and reopen rates, defect age.
