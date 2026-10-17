---
id: keystone-qe-testability
kind: deterministic
command: bun {{HARNESS_DIR}}/tools/aidlc-sensor-keystone-qe-testability.ts
default_severity: advisory
fire_on: gate
description: Every requirement and story has acceptance criteria a test can decide
category: keystone-qe
matches: '**/{aidlc-docs,intents}/**'
input_schema:
  output_path: string
  stage_slug: string
output_schema:
  pass: boolean
  findings_count: integer
  findings: string[]
  reason: string
timeout_seconds: 120
---

# keystone-qe-testability sensor

Reads the stage's record: every requirement or story heading (FR-, NFR-, US-, REQ-, STORY- ids) needs `AC-<n>:` criteria, and a criterion with a vague word and no measure (fast, easy, intuitive, robust, ...) cannot be decided.

The worker (`tools/aidlc-sensor-keystone-qe-testability.ts`) runs the project's own Keystone
(`node_modules/.bin/keystone aidlc-sensor testability`), so the verdict comes from the same deterministic
checks the team's CI runs (Keystone ADR 0011: no model is called). Without Keystone installed in the
project the worker exits 127 and AI-DLC records the check as unavailable.
