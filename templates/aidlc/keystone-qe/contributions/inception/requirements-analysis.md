---
target: requirements-analysis
plugin: keystone-qe
adds:
  scopes:
    - keystone-qe-tdd
  sensors:
    - keystone-qe-testability
  required_sections:
    - 'Acceptance Criteria'
fragments:
  - anchor: after-step:10
    order: 500
---

## fragment: after-step:10

### Keystone QA/QE: Testable requirements

For every functional and non-functional requirement, write acceptance criteria a test can decide,
as `AC-<n>:` lines under the requirement, with measurable values for every non-functional one
(p95 in ms, error rate, availability, WCAG level), in an `## Acceptance Criteria` section. Mark each
requirement's risk (high, medium, low) by its impact and likelihood. A requirement nobody can test
goes back to the requester as a clarifying question, never into design. The
`keystone-qe-testability` sensor reports the gaps.
