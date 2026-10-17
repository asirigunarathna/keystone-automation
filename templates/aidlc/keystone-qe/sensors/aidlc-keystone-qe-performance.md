---
id: keystone-qe-performance
kind: deterministic
command: npx keystone aidlc-sensor performance
default_severity: advisory
description: Performance budgets of the latest run hold (p95, p99, error rate, throughput) whatever load tool ran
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

# keystone-qe-performance sensor

Reads the latest run summary. Every load case over its SLA profile is a finding, named with its tool and the budget it broke.

Deterministic (Keystone ADR 0011): the same artifacts and results give the same verdict; no model is
called. AI-DLC sensors are advisory today; Keystone's own gate in the client's CI is the blocking
authority, so a finding here is also a finding there.
