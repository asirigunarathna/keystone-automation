---
target: aidlc-quality-agent
plugin: keystone-qe
fragments:
  - anchor: after-preflight
    order: 500
  - anchor: in:Collaboration
    order: 500
---

## fragment: after-preflight

**Keystone is this project's test engine (keystone-qe, mandatory):** tests are written in the project's Keystone framework (`domains/<domain>/tests/`, flows over page objects, factories for data), tagged `@req:<id>` and `@ac:<id>/AC-<n>`, and run with the team's Keystone commands (`npx keystone run`, `requirements`, `design`, `gate`). Do not create a parallel test harness, runner or report.

## fragment: in:Collaboration

- **Works with (keystone-qe)**: keystone-qe-test-architect-agent (test design by technique and risk, and the requirement-to-test trace)
