---
id: keystone-qe-performance
kind: deterministic
command: bun {{HARNESS_DIR}}/tools/aidlc-sensor-keystone-qe-performance.ts
default_severity: advisory
fire_on: gate
description: Load cases over their SLA budgets in the latest results, whichever load tool ran them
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

# keystone-qe-performance sensor

Reads `reports/keystone-results.json`; each load metric outside its budget (k6, JMeter, Gatling, Locust or Artillery, judged the same way) is a finding.

The worker (`tools/aidlc-sensor-keystone-qe-performance.ts`) runs the project's own Keystone
(`node_modules/.bin/keystone aidlc-sensor performance`), so the verdict comes from the same deterministic
checks the team's CI runs (Keystone ADR 0011: no model is called). Without Keystone installed in the
project the worker exits 127 and AI-DLC records the check as unavailable.
