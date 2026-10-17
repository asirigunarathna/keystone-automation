# Playwright and cross-stack functional/NFR integrations

- **Status:** Reviewed and accepted for Keystone's internal best-practices library
- **Reviewed:** 2026-10-16
- **Scope:** Playwright browser journeys combined with performance, trace-based, security, API and agent tools; k6 request tracing with Jaeger or Grafana Tempo
- **Version scope:** Upstream documentation checked on the review date; no client dependency versions or compatibility matrix were supplied. Verify pinned versions and the target environment before adoption.
- **Owner decision:** The owner requested research and updates to the appropriate Keystone knowledge homes on 2026-10-16. This accepts the evidence-backed practice below, not a change to product scope, maturity, or shipped integrations.

## Context

Functional browser tests, protocol load tests, browser-performance tests, trace assertions, DAST, and agent-driven exploration observe different things. Compose them as separate evidence sources with explicit prerequisites; one passing run does not substitute for the others or prove unmeasured layers.

## Practice

1. **Keep the functional oracle explicit.** Playwright assertions prove the selected browser behavior. A load profile, trace assertion, security scan, or MCP exploration adds evidence but does not define expected product behavior or silently change the functional suite.
2. **Use k6 browser for browser-level performance, not as a Playwright runner.** The k6 browser module uses k6's browser API and reports browser metrics and Web Vitals. Use protocol-level k6 scenarios for broad request load, and a representative browser workload to measure user-visible behavior. Budget browser VUs separately; browser-level load consumes substantially more resources than protocol-level load.
3. **Use Artillery's Playwright engine with an Artillery load profile.** It runs Playwright API functions as Artillery virtual-user scenarios and can reuse Playwright code, but it is not a drop-in invocation of the ordinary Playwright Test runner. Artillery documents cloud-container execution on AWS Fargate or Azure ACI, with a rule of thumb of one vCPU per concurrent browser VU. Size and benchmark the deployment; do not promise thousands of users without capacity and cost evidence. Viewing recorded Playwright traces requires an Artillery Cloud account and the `--record` option.
4. **Use Tracetest when the services emit usable traces.** The Playwright integration can capture a browser-triggered trace and assert on its spans. Configure application instrumentation, an OpenTelemetry-compatible tracing backend, the Tracetest agent, and required credentials first. A database assertion is possible only when the relevant database operation is represented in the captured trace and the assertion selects it.
5. **Treat ZAP proxy traffic and baseline scans as scoped passive evidence.** Playwright can be configured to use a proxy, including a ZAP proxy, but the browser must actually send the in-scope traffic through it. ZAP's baseline scan spiders the target and waits for passive rules; it does not perform attacks. It is not a complete vulnerability assessment and does not guarantee a report of every issue merely because a regression suite ran. Configure scope and alert thresholds; perform active scans only with explicit authorization.
6. **Treat MCP as an interaction protocol, not a local-model feature.** Playwright MCP exposes browser automation through structured accessibility snapshots. MCP does not select or host the model; local versus remote inference depends on the MCP host and its configuration. The protocol does not guarantee human-like intent or test healing. Follow the reusable [test-agent supervision workflow](../skills/test-agent-supervision/SKILL.md) and its human review gates for agent actions and outputs.
7. **Separate k6 metrics from application traces.** k6's OpenTelemetry output exports k6 metrics; it does not by itself export application traces. To correlate a k6 request with Jaeger or Tempo, propagate a valid trace context (for example, W3C `traceparent`) and ensure the service extracts it, creates spans, and exports those spans to the configured tracing backend. The optional Tracetest k6 extension is a separate integration for checking traces; it is not a general Jaeger/Tempo exporter.
8. **Keep API and mobile tools in their own roles.** Bruno and Maestro are already in Keystone's tool landscape. SuperTest is a Node.js HTTP assertion library for server applications, not a general cross-language API platform; inventorying it does not establish Keystone parity.

## Keystone fit

- **TPE-4 / #498:** performance-tool parity is Partial. The k6 and Artillery distinctions above do not change parity.
- **TPE-6 / #501 and #503:** API and security-tool parity is Missing. SuperTest is catalogued as an unranked candidate; no adapter is claimed.
- **PRF-1..4 / #544:** performance diagnosis from spans and queries remains Missing.
- **OPS-4 / #520 and OPS-5 / #203:** trace-based testing and observability integration remain Missing.
- **AGT-2..3 / #518:** supervised agent workflow and agentic-tool adapters remain Missing.

These notes add no product requirement, integration adapter, deterministic rule, or capability status. Existing cross-tool agent approval and security-baseline rules remain authoritative; these setup and interoperability details are Playwright- or stack-specific.

## Evidence

Reviewed 2026-10-16:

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
