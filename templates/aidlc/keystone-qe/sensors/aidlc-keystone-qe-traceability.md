---
id: keystone-qe-traceability
kind: deterministic
command: npx keystone aidlc-sensor traceability
default_severity: advisory
description: Every requirement and acceptance criterion is reached by a test tagged with it (@req, @ac)
category: document-traceability
matches: '**/{aidlc-docs,intents}/**'
input_schema:
  output_path: string
  stage_slug: string
output_schema:
  pass: boolean
  findings_count: integer
  findings: string[]
  reason: string
timeout_seconds: 60
---

# keystone-qe-traceability sensor

Collects the requirement and criterion ids the stages wrote and the Keystone tags in the client's tests (`@req:<id>`, `@ac:<id>/AC-n`). An id no test names is a finding; the requirement ledger (`npx keystone requirements`) later turns tags into executed verdicts.

Deterministic (Keystone ADR 0011): the same artifacts and results give the same verdict; no model is
called. AI-DLC sensors are advisory today; Keystone's own gate in the client's CI is the blocking
authority, so a finding here is also a finding there.
