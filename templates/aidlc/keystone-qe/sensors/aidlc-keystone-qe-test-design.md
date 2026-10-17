---
id: keystone-qe-test-design
kind: deterministic
command: bun {{HARNESS_DIR}}/tools/aidlc-sensor-keystone-qe-test-design.ts
default_severity: advisory
fire_on: gate
description: The test design check's findings: techniques and risks the plan expects but the tests lack
category: keystone-qe
matches: "**/{aidlc-docs,intents}/**"
input_schema:
  output_path: string
  stage_slug: string
output_schema:
  pass: boolean
  findings_count: integer
  findings: string[]
  reason: string
timeout_seconds: 300
---

# keystone-qe-test-design sensor

Runs `npx keystone design` and reports each finding of `reports/design.md`.

The worker (`tools/aidlc-sensor-keystone-qe-test-design.ts`) runs the project's own Keystone
(`node_modules/.bin/keystone aidlc-sensor test-design`), so the verdict comes from the same deterministic
checks the team's CI runs (Keystone ADR 0011: no model is called). Without Keystone installed in the
project the worker exits 127 and AI-DLC records the check as unavailable.
