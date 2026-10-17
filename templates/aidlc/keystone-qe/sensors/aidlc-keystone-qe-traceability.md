---
id: keystone-qe-traceability
kind: deterministic
command: bun {{HARNESS_DIR}}/tools/aidlc-sensor-keystone-qe-traceability.ts
default_severity: advisory
fire_on: gate
description: Every requirement id in the record is reached by a test tagged @req:<id> in the project's Keystone framework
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

# keystone-qe-traceability sensor

Reads the requirement and story ids in the stage's record and the `@req:`/`@ac:` tags of the tests under `domains/`; each id no test reaches is a finding.

The worker (`tools/aidlc-sensor-keystone-qe-traceability.ts`) runs the project's own Keystone
(`node_modules/.bin/keystone aidlc-sensor traceability`), so the verdict comes from the same deterministic
checks the team's CI runs (Keystone ADR 0011: no model is called). Without Keystone installed in the
project the worker exits 127 and AI-DLC records the check as unavailable.
