---
target: functional-design
plugin: keystone-qe
adds:
  sensors:
    - keystone-qe-test-design
  required_sections:
    - 'Test Design'
fragments:
  - anchor: after-step:4
    order: 500
---

## fragment: after-step:4

### Keystone QA/QE: Test design by technique

For each business rule, choose the technique that tests it — equivalence classes and boundary
values for inputs, decision tables for rule combinations, state transitions for lifecycles,
pairwise for configuration — and record it in a `## Test Design` section with the cases it yields.
High-risk rules get every applicable technique.
