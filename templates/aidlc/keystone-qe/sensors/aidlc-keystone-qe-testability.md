---
id: keystone-qe-testability
kind: deterministic
command: npx keystone aidlc-sensor testability
default_severity: advisory
description: Every requirement and story carries acceptance criteria a test can decide (Keystone REQ rules)
category: document-shape
matches: '**/{aidlc-docs,intents}/**'
input_schema:
  output_path: string
  stage_slug: string
output_schema:
  pass: boolean
  findings_count: integer
  findings: string[]
  reason: string
timeout_seconds: 30
---

# keystone-qe-testability sensor

Reads the requirements and stories the stage wrote. A requirement or story without acceptance criteria, or a criterion that no machine or person could decide (vague words such as fast, easy, user-friendly, etc.), is a finding.

Deterministic (Keystone ADR 0011): the same artifacts and results give the same verdict; no model is
called. AI-DLC sensors are advisory today; Keystone's own gate in the client's CI is the blocking
authority, so a finding here is also a finding there.
