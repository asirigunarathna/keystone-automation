---
id: keystone-qe-test-design
kind: deterministic
command: npx keystone aidlc-sensor test-design
default_severity: advisory
description: Test cases name their design technique and high-risk domains are covered (Keystone DES and STR rules)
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
timeout_seconds: 120
---

# keystone-qe-test-design sensor

Runs Keystone's design check (`npx keystone design`) over the client's tests and profile. Each finding — a case without a technique, a high-risk domain without cases, a risk without coverage — is reported.

Deterministic (Keystone ADR 0011): the same artifacts and results give the same verdict; no model is
called. AI-DLC sensors are advisory today; Keystone's own gate in the client's CI is the blocking
authority, so a finding here is also a finding there.
