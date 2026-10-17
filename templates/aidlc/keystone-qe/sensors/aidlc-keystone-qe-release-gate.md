---
id: keystone-qe-release-gate
kind: deterministic
command: npx keystone aidlc-sensor release-gate
default_severity: advisory
description: The release gate's verdict from the latest run: GO, CONDITIONAL with its risks, or NO-GO
category: document-shape
matches: "**/{aidlc-docs,intents}/**"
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

# keystone-qe-release-gate sensor

Runs `npx keystone gate` on the latest results. NO-GO fails; CONDITIONAL passes with each risk listed as a finding for the release owner to accept; GO passes.

Deterministic (Keystone ADR 0011): the same artifacts and results give the same verdict; no model is
called. AI-DLC sensors are advisory today; Keystone's own gate in the client's CI is the blocking
authority, so a finding here is also a finding there.
