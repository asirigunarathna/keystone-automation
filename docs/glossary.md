# Glossary

| Term                    | Meaning                                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Amber**               | A finding reported but not failing (for example a spec gap); listed in the summary.                                  |
| **API layers**          | L0 stability, L1 coverage, L2 contract (generated from OpenAPI); L3 module rules and L4 business journeys (written). |
| **Case**                | One test, written once and tagged into every suite it belongs to.                                                    |
| **Client workspace**    | `clients/<client>/`: profile, config, domains, known failures; everything client-specific.                           |
| **Domain**              | A business area (`domains/<domain>/`) holding its ui objects, flows, API clients, data and tests.                    |
| **Expected failure**    | A case registered in `known-failures.json`; it still runs and turns red if the defect is fixed.                      |
| **Export**              | The client's copy of Keystone: core, selected modules, their workspace; no other clients, no IP history.             |
| **Flow**                | Business actions built from ui objects and API clients; what UI tests call.                                          |
| **Framework generator** | `npm run ks -- init`: profile in, client framework and test strategy out.                                            |
| **Known failure**       | A defect registered with a bug, environments, reviewer and expiry (DEF-002).                                         |
| **Profile**             | `profile.json`: a client's systems, domains, risks, wants and constraints.                                           |
| **Proving ground**      | Keystone's own QA gate against real systems under test (Petstore, PetClinic, Juice Shop).                            |
| **Quarantine**          | `@quarantine`: a flaky case excluded from gates and fixed or deleted within two weeks.                               |
| **Rule base**           | `rules/*.json`: Keystone's QA/QE practice as enforceable rules (`docs/rules.md`).                                    |
| **Run policy**          | Which tags run on each trigger (pre-push, pr, pre-stage, stage, main, nightly) and where.                            |
| **Scaffold**            | A `.scaffold.ts` starter; not run until made a real test.                                                            |
| **Summary**             | `reports/summary.md`/`.json`: the compact result people and agents read first.                                       |
| **Target**              | Where a run happens: local, container or cloud (ADR 0010).                                                           |
| **Trigger**             | The moment a run happens; selects cases through the run policy.                                                      |
| **UI object**           | The only place a screen's locators live.                                                                             |
