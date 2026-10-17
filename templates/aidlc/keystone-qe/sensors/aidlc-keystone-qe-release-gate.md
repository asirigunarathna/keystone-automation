---
id: keystone-qe-release-gate
kind: deterministic
command: bun {{HARNESS_DIR}}/tools/aidlc-sensor-keystone-qe-release-gate.ts
default_severity: blocking
fire_on: gate
description: The release gate's verdict on the latest run: NO-GO blocks this gate; CONDITIONAL passes with each risk listed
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

# keystone-qe-release-gate sensor

Runs `npx keystone gate` on the latest results. NO-GO fails and, as a blocking gate sensor, stops the stage gate until the blockers are fixed or a person overrides it in the logged two-choice prompt. CONDITIONAL passes with each risk listed for the release owner; GO passes. With no results yet the verdict is "no gate": run the suites first.

The worker (`tools/aidlc-sensor-keystone-qe-release-gate.ts`) runs the project's own Keystone
(`node_modules/.bin/keystone aidlc-sensor release-gate`), so the verdict comes from the same deterministic
checks the team's CI runs (Keystone ADR 0011: no model is called). Without Keystone installed in the
project the worker exits 127 and AI-DLC records the check as unavailable.
