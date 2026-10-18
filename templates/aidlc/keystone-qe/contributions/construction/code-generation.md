---
target: code-generation
plugin: keystone-qe
adds:
  scopes:
    - keystone-qe-tdd
  consumes:
    - artifact: keystone-qe-acceptance-tests
      required: false
  sensors:
    - keystone-qe-traceability
fragments:
  - anchor: after-step:4
    order: 500
---

## fragment: after-step:4

**Keystone is this project's test engine (keystone-qe, mandatory):** tests are written in the project's Keystone framework (`domains/<domain>/tests/`, flows over page objects, factories for data), tagged `@req:<id>` and `@ac:<id>/AC-<n>`, and run with the team's Keystone commands (`npx keystone run`, `requirements`, `design`, `gate`). Do not create a parallel test harness, runner or report.

### Keystone QA/QE: Tests that trace

Generate tests in the client's Keystone framework layout (`domains/<domain>/tests/<web|api>`, flows
over page objects), each tagged with its suite, `@domain:`, `@req:<id>` and `@ac:<id>/AC-<n>`, and
in high-risk domains with `@technique:` and `@risk:`. Agent-written tests are drafts
(`*.draft.spec.ts`) until a person reviews them.

When `keystone-qe-acceptance-tests` exists (the keystone-qe-test-design stage ran), its failing tests
are the target: the plan names which of them each unit makes pass, and generation continues until
they pass. Never weaken, skip or rewrite an acceptance test to make it pass; a test that is wrong
goes back to the person with the reason.
