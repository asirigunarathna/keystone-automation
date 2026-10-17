---
target: observability-setup
plugin: keystone-qe
adds:
  produces: []
fragments:
  - anchor: after-step:3
    order: 500
---

## fragment: after-step:3

### Keystone QA/QE: Tests that link to traces

Propagate W3C trace context from tests to services (OpenTelemetry), so every failing or slow test
links to its backend trace in the team's own platform (Jaeger, Tempo, Grafana, Datadog, New Relic,
Dynatrace). Tests can assert on traces: an order's spans through each service it must reach.
