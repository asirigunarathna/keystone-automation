# Glossary — {{CLIENT}} test automation

| Term                        | Meaning                                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **API layers**              | L0 stability, L1 coverage, L2 contract (generated from OpenAPI); L3 module rules and L4 business journeys (written). |
| **Case**                    | One test, written once and tagged into every suite it belongs to.                                                    |
| **Domain**                  | A business area (`domains/<domain>/`) holding its ui objects, flows, API clients, data and tests.                    |
| **Entry and exit criteria** | When a run may start and when testing may stop, stated in `TEST-STRATEGY.md`; exit criteria are KPI targets.         |
| **Expected failure**        | A case registered in `known-failures.json`; it still runs and turns red when the defect is fixed.                    |
| **Flow**                    | Business actions built from ui objects and API clients; what UI tests call.                                          |
| **Gate**                    | `npx keystone gate`: a GO, CONDITIONAL or NO-GO verdict with the risks and evidence behind it.                       |
| **KPI**                     | A measure from the Keystone KPI catalogue with a target and an owner, computed by `npx keystone kpis`.               |
| **Oracle**                  | The independent source of a case's expected result: specification, contract, model or approved baseline.             |
| **Quarantine**              | `@quarantine`: a flaky case excluded from gates and fixed or deleted within two weeks.                               |
| **Risk register**           | The product risks in `TEST-STRATEGY.md`, scored likelihood × impact, each with an owner and mitigation.              |
| **Run policy**              | Which tags run on each trigger (pre-push, pr, pre-stage, stage, main, nightly) and where.                            |
| **Scaffold**                | A `.scaffold.ts` starter; not run until made a real `.spec.ts`.                                                      |
| **Severity and priority**   | Severity is the impact, set by testing; priority is the fixing order, set by the business in triage.                 |
| **Summary**                 | `reports/summary.md`: the compact result people and agents read first.                                               |
| **Technique**               | The design technique behind a case (`@technique:`), from the specification, structure or experience family.          |
| **UI object**               | The only place a screen's locators live.                                                                             |
