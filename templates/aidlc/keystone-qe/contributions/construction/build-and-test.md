---
target: build-and-test
plugin: keystone-qe
adds:
  scopes:
    - keystone-qe-tdd
  produces:
    - keystone-qe-gate-record
  sensors:
    - keystone-qe-traceability
    - keystone-qe-test-design
    - keystone-qe-release-gate
  required_sections:
    - 'Keystone Gate'
fragments:
  - anchor: after-step:9
    order: 500
---

## fragment: after-step:9

**Keystone is this project's test engine (keystone-qe, mandatory):** tests are written in the project's Keystone framework (`domains/<domain>/tests/`, flows over page objects, factories for data), tagged `@req:<id>` and `@ac:<id>/AC-<n>`, and run with the team's Keystone commands (`npx keystone run`, `requirements`, `design`, `gate`). Do not create a parallel test harness, runner or report.

### Keystone QA/QE: Keystone runs and gates the build

Run the client's Keystone suites for this change (`RUN_TRIGGER=pr npm test`), then
`npx keystone design`, `npx keystone requirements` and `npx keystone gate`. Record the gate verdict
(GO, CONDITIONAL with its risks, NO-GO), the requirement ledger's verdicts and the run summary in a
`## Keystone Gate` section. NO-GO stops the stage; CONDITIONAL needs the release owner to accept each
risk.
