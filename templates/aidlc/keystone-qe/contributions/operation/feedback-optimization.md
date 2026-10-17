---
target: feedback-optimization
plugin: keystone-qe
adds:
  produces: []
fragments:
  - anchor: after-step:3
    order: 500
---

## fragment: after-step:3

### Keystone QA/QE: Quality measured, before and after

Review the evidence center (`npx keystone evidence`): KPIs against targets, trends, forecasts with
intervals, escaped defects, flaky tests and pipeline health. Each finding becomes a story or a test
in the next iteration.
