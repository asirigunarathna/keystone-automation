# 0012 — k6 as the load tool behind the perf module

- Status: accepted
- Amended by: [ADR 0019](0019-tool-parity-carved-engine.md) — tools are peers; this choice is a recommendation for new work
- Date: 2026-10-09

## Context

Keystone measures speed in two places today: page-ready and render metrics in UI journeys, and per-request timing budgets in the API module. Neither produces load. The perf module (#24) needs one load tool it wraps by default, so client frameworks start from a decision rather than a debate, while a client's existing tool stays usable (selection criteria, `catalogue/capabilities.json`).

## Options, scored

Scores 1–5 (5 best) against the criteria agreed on the card; weights reflect what matters most for a reusable framework.

| Criterion (weight)                                     | k6                                                        | Artillery                     | Gatling                              | Locust                   | JMeter                    |
| ------------------------------------------------------ | --------------------------------------------------------- | ----------------------------- | ------------------------------------ | ------------------------ | ------------------------- |
| Scripting in the framework's language, JS/TS (×3)      | 5 — JS, TS via bundling or k6 ≥ 0.52 native               | 5 — JS/YAML                   | 2 — Scala/Java/Kotlin (JS SDK new)   | 1 — Python               | 1 — XML/GUI               |
| Runs local-first, small footprint, no JVM (×3)         | 5 — single Go binary, official ~100 MB image              | 3 — Node runtime              | 2 — JVM                              | 3 — Python runtime       | 1 — JVM, heavy            |
| Thresholds as pass/fail gates (×2)                     | 5 — built-in thresholds, non-zero exit                    | 4 — ensure plugin             | 4 — assertions                       | 2 — custom code          | 3 — assertions, listeners |
| Machine-readable results for the results model (×2)    | 5 — `--summary-export` JSON, `handleSummary`, JSON stream | 4 — JSON report               | 3 — simulation.log, JSON via plugins | 3 — CSV stats            | 3 — JTL/CSV               |
| Protocol coverage: HTTP, WebSocket, gRPC, browser (×1) | 4 — HTTP, WS, gRPC, browser module                        | 4 — HTTP, WS, Socket.IO, more | 5 — broad                            | 3 — HTTP; others by code | 5 — broadest              |
| Client familiarity and hiring market (×1)              | 4                                                         | 3                             | 4                                    | 3                        | 5                         |
| Licence fit for running as a tool in client CI (×1)    | 4 — AGPL-3.0 (running unmodified is fine; no embedding)   | 5 — MPL-2.0                   | 5 — Apache-2.0                       | 5 — MIT                  | 5 — Apache-2.0            |
| **Weighted total (max 65)**                            | **62**                                                    | **52**                        | **40**                               | **33**                   | **33**                    |

## Decision

- **k6 is the default load tool.** The perf module runs k6 scripts from the client workspace (`clients/<client>/perf/*.js`) in the official container image on the local container runtime (ADR 0010), or a local `k6` binary when present, and converts k6's summary into Keystone metrics with budgets.
- **Keystone never links k6 into its code**; it runs the unmodified binary or image, which keeps the AGPL obligations out of client frameworks. Clients with licence restrictions use the alternative bridge.
- **Alternatives by criterion:** JMeter for clients with existing JMX plans or protocols only it covers; Gatling for JVM teams with existing simulations; Artillery when a client already uses it. These enter through the results import (#199), not as rewrites.
- Load runs are never part of PR checks: smoke load locally and at stage, full load profiles on a schedule or before releases, against environments sized for it.

## Consequences

- One scripting language (TS/JS) across UI, API and load tests.
- The capability catalogue lists k6 as the perf default with JMeter, Gatling and Artillery as alternatives and their criteria.
- Revisit if k6's licence or distribution changes, or if a client portfolio is dominated by JVM tooling.
