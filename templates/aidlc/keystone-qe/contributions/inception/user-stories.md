---
target: user-stories
plugin: keystone-qe
adds:
  scopes:
    - keystone-qe-tdd
  sensors:
    - keystone-qe-testability
    - keystone-qe-traceability
fragments:
  - anchor: after-step:8
    order: 500
---

## fragment: after-step:8

### Keystone QA/QE: Stories ready to test

Every story names its requirement on a `Requirement: <id>` line and carries its own `AC-<n>:`
criteria. For each story, note whether each criterion is decided by automation, by a person
(usability, accessibility judgement, exploratory) or both; Keystone's manual plan
(`npx keystone manual plan`) turns that into charters later.
