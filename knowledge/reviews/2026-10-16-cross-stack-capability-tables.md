# Review: cross-stack functional and NFR capability tables

- **Prepared:** 2026-10-16
- **Review status:** Reviewed; scoped practice and factual catalogue additions promoted on 2026-10-16
- **Source:** Owner-supplied `Untitled.pages`, SHA-256 `96f0eda2a544a60932a4ef66eecce89fee808ac25964fc2026901af1f519fabf`
- **Capture:** Complete. The supplied Pages document was converted locally to PDF for text extraction; the extracted tables were readable. The original document is not copied into the repository.
- **Owner decision:** The owner requested evidence-based research and updates to Keystone's skills, best practices and factual catalogue. Promote the directly supported, scoped practice below. This does not approve new product requirements, parity claims, or shipped integrations.

## Claim review

| Claim or stack from the tables                                                                  | Evidence and disposition                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Playwright, Maestro, Bruno, k6, Tracetest, Artillery, ZAP and Playwright MCP are in scope       | **Duplicate/already catalogued.** These tools are already represented in `catalogue/landscape.json`; their presence is inventory, not proof of adapter parity. Maestro requires no new practice for the proposed combinations.                                                                                                                         |
| Maestro as the mobile automation option                                                         | **Supported and already catalogued.** Maestro documents YAML flows for mobile and web UI automation that run against a target device. The supplied table lists it as a tool, not as a cross-tool integration; no duplicate skill or Keystone adapter status was added.                                                                                 |
| Bruno / SuperTest as the API stack                                                              | **Partly duplicate; add factual inventory.** Bruno is already catalogued. SuperTest's official repository describes HTTP assertions over Node HTTP servers. Add SuperTest as open-source inventory without assigning a parity level or claiming general API-tool support.                                                                              |
| Playwright + k6 measures browser performance while k6 generates broad API load                  | **Qualified.** k6's browser module provides browser-level tests and Web Vitals, but is not an adapter that executes Playwright Test unchanged. Use protocol scenarios for broad load and a representative browser workload for user-visible performance.                                                                                               |
| Playwright + Tracetest/OpenTelemetry asserts distributed-service behavior                       | **Supported with prerequisites.** The documented Playwright integration captures trace context and supports trace assertions; services must be instrumented and export relevant spans, with the Tracetest agent/backend configured. Database-level checks require database spans.                                                                      |
| Playwright + ZAP automatically produces a complete vulnerability report from regression traffic | **Not supported as stated.** Playwright can use a proxy. ZAP Baseline performs spidering and passive scanning, not active attacks; it only reports what its configured scan observes. Scope and thresholds are explicit, and active testing requires authorization.                                                                                    |
| Artillery reuses Playwright code and scales browser users on cloud containers                   | **Supported with qualification.** Artillery has a Playwright engine and documents reuse of Playwright code plus cloud-container options. The documented planning guidance is approximately one vCPU per concurrent browser VU; scale requires capacity and cost planning. Viewing recorded traces requires Artillery Cloud and `--record`.             |
| Playwright MCP enables local LLMs to use human-like intent                                      | **Partly supported; locality/intent claim rejected.** Playwright MCP exposes browser automation through accessibility snapshots. MCP separates host, client and server and does not define model execution; local inference depends on host configuration. It does not guarantee human-like intent or healing. Existing agent-supervision rules apply. |
| k6 + Jaeger/Grafana Tempo injects tracing headers and identifies backend causes                 | **Qualified.** W3C context propagation can correlate a request with service spans only when headers are valid and the services extract context, emit spans and export them to the tracing backend. k6's OTLP output is for metrics, not application traces. The Tracetest k6 extension is a separate option for trace assertions.                      |

## Knowledge-home disposition

- **Best practices:** added [Playwright and cross-stack functional/NFR integrations](../../best-practices/playwright-cross-stack-integrations.md) for the verified tool-specific setup, prerequisites and limitations.
- **Skills:** linked the specific Playwright practice from the reusable [test-agent supervision skill](../../skills/test-agent-supervision/SKILL.md). The existing workflow already governs planning, evidence, proposals and human review; no duplicate workflow was added.
- **Catalogue:** added SuperTest, Jaeger and Grafana Tempo to `catalogue/landscape.json` as open-source inventory only, without a parity level or built status. No integrations were added to `catalogue/integrations.json`; this study implemented no Keystone adapters.
- **Rules:** no new rule. The recommendations are stack-specific; existing agent approval, NFR and security-baseline rules remain the governing sources.
- **Product:** no SRS status or plan changed. Relevant work remains under TPE-4 (#498), TPE-6 (#501/#503), PRF-1..4 (#544), OPS-4/5 (#520/#203), and AGT-2/3 (#518).

## Official sources checked

- [Grafana k6 browser module](https://grafana.com/docs/k6/latest/using-k6-browser/)
- [Grafana k6 OpenTelemetry metrics output](https://grafana.com/docs/k6/latest/results-output/real-time/opentelemetry/)
- [Grafana k6 HTTP requests](https://grafana.com/docs/k6/latest/using-k6/http-requests/)
- [Artillery Playwright engine](https://www.artillery.io/docs/reference/engines/playwright)
- [Artillery: load testing with Playwright](https://www.artillery.io/docs/playwright)
- [Tracetest Playwright integration](https://docs.tracetest.io/tools-and-integrations/playwright)
- [Tracetest k6 extension](https://docs.tracetest.io/tools-and-integrations/k6)
- [ZAP Baseline Scan](https://www.zaproxy.org/docs/docker/baseline-scan/)
- [Playwright browser proxy configuration](https://playwright.dev/docs/api/class-browsertype#browser-type-launch-option-proxy)
- [Microsoft Playwright MCP repository](https://github.com/microsoft/playwright-mcp)
- [MCP architecture](https://modelcontextprotocol.io/docs/learn/architecture)
- [OpenTelemetry context propagation](https://opentelemetry.io/docs/concepts/context-propagation/)
- [Jaeger architecture](https://www.jaegertracing.io/docs/2.22/architecture/)
- [Grafana Tempo documentation](https://grafana.com/docs/tempo/latest/)
- [Maestro documentation](https://docs.maestro.dev/)
- [SuperTest repository](https://github.com/forwardemail/supertest)
- [Bruno documentation](https://docs.usebruno.com/)
