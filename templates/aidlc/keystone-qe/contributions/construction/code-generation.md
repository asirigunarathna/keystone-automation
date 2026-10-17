---
target: code-generation
plugin: keystone-qe
adds:
  sensors:
    - keystone-qe-traceability
fragments:
  - anchor: after-step:4
    order: 500
---

## fragment: after-step:4

### Keystone QA/QE: Tests that trace

Generate tests in the client's Keystone framework layout (`domains/<domain>/tests/<web|api>`, flows
over page objects), each tagged with its suite, `@domain:`, `@req:<id>` and `@ac:<id>/AC-<n>`, and
in high-risk domains with `@technique:` and `@risk:`. Agent-written tests are drafts
(`*.draft.spec.ts`) until a person reviews them.
