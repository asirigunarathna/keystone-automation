---
target: performance-validation
plugin: keystone-qe
adds:
  sensors:
    - keystone-qe-performance
fragments:
  - anchor: after-step:3
    order: 500
---

## fragment: after-step:3

### Keystone QA/QE: One SLA, any load tool

Run the SLA profiles with `perf.run(<script>, { tool, system })` in the team's load tool, in its
pinned container, against the deployed environment. Keystone normalises every tool's results to
the same metrics and fails a budget the same way.
