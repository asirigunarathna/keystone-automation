---
target: nfr-requirements
plugin: keystone-qe
adds:
  sensors:
    - keystone-qe-performance
  required_sections:
    - 'SLA Profile'
fragments:
  - anchor: after-step:5
    order: 500
---

## fragment: after-step:5

### Keystone QA/QE: Workload and SLA profiles

Write the workload profile (users, duration, ramp) and the SLA profile (p95, p99, error rate,
throughput) for each critical journey in a `## SLA Profile` section. Keystone runs them in the
team's load tool — k6, JMeter, Gatling, Locust or Artillery — and judges every tool by the same
budgets.
