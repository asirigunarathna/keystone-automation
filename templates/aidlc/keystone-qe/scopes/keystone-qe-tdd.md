---
name: keystone-qe-tdd
plugin: keystone-qe
depth: Standard
testStrategy: Standard
keywords:
  - tdd
  - test-driven
  - test first
  - acceptance tests
  - quality
description: Test-driven delivery with Keystone in control of quality - failing acceptance tests before code, a release gate before merge
skeleton: off
runner: true
review_cap: advisory
guard_policy: off
sensors: on
learnings: on
summary_confirmation: off
plan_approval: on
collaborators: off
---

# keystone-qe-tdd scope

Test-driven delivery for teams whose quality engineering runs on Keystone. Every requirement gets
decidable acceptance criteria, those criteria become failing Keystone tests before any code is
generated, the code is built until they pass, and Keystone's release gate decides whether the work
may merge.

## Why these stages, why skip those

The route keeps what a test-first change needs and nothing else: understand existing code
(reverse-engineering, when there is code), state what "done" means (requirements-analysis,
user-stories), turn it into failing tests (keystone-qe-test-design), make them pass
(code-generation), prove it in the team's own suites and gate (build-and-test), and keep it proven
on every change (ci-pipeline). Product discovery, broad design and operations are left to the
`feature` and `enterprise` routes, where keystone-qe adds the same controls.

## Membership

Keyword triggers: `tdd`, `test-driven`, `test first`, `acceptance tests`, `quality`. The
keystone-qe contributions add this scope to reverse-engineering, requirements-analysis,
user-stories, code-generation, build-and-test and ci-pipeline; keystone-qe-test-design declares it
itself.
