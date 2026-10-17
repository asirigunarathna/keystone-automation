---
target: workspace-detection
plugin: keystone-qe
adds:
  produces:
    - keystone-qe-assessment
fragments:
  - anchor: after-step:5
    order: 500
---

## fragment: after-step:5

### Keystone QA/QE: Keystone assessment and adoption

Run `npx keystone assess --repo .` (read-only) and record its as-is report: tools, suites, CI,
trackers and specs already in the workspace. Run `npx keystone adopt --repo .` without `--port` to
list the existing suites Keystone will run as peers (ADR 0019): no team changes tool to use Keystone.
Write `keystone-qe-assessment.md` with `## As-is`, `## Existing suites` and `## Gaps`.
