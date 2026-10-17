---
target: incident-response
plugin: keystone-qe
adds:
  produces: []
fragments:
  - anchor: after-step:3
    order: 500
---

## fragment: after-step:3

### Keystone QA/QE: Every incident becomes a test

For each incident, file the defect with Keystone (`npx keystone defects file`) so it traces both
ways to the cases that reproduce it; register it as a known failure until fixed, and add the
reproducing case to regression. A production issue names its requirement, so the trace shows which
test should have caught it (`npx keystone trace`).
