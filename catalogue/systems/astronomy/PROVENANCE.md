# Astronomy Shop (OpenTelemetry Demo 3.1.0)

Vendored configuration of the [OpenTelemetry Demo](https://github.com/open-telemetry/opentelemetry-demo) at tag **3.1.0** (Apache-2.0, see `LICENSE`): the compose files, the upstream `.env` (kept as `upstream.env`: repositories ignore `.env`, which is how acme lost it), and the collector, flagd, PostgreSQL, Jaeger, Grafana and Prometheus configuration. The services run from the published images `ghcr.io/open-telemetry/demo:3.1.0-*`.

Why it is in the catalogue (#608): polyglot microservices behind one web frontend and HTTP/gRPC APIs, Kafka and PostgreSQL with accounting and fraud detection, an AI shopping assistant, flagd feature flags that inject real failures, and OpenTelemetry traces in Jaeger.

Keystone's changes live in `keystone.env`, `keystone.override.yaml` and `keystone-otelcol.yml`, plus one reviewed `pii-allow` note on the upstream collector comment that shows the demo's public synthetic test card (Keystone's personal-data scan flags any Luhn-valid number); an upgrade is a re-vendor of a newer tag. Frontend: http://localhost:8090.

## Upstream defects found while adopting it

- Tag 3.1.0's `.env` sets `DEMO_VERSION=latest` and `IMAGE_VERSION=3.0.0`: the release, used as published, runs floating `latest` images. Both are pinned in `keystone.env`; generation refuses any image that still floats (I-037).
- The `recommendation` health check uses `nc`, absent from the 3.1.0 image: the service never turns healthy and the frontend proxy never starts. The image has no `bash` either (acme's earlier `bash` check only passed because it ran the floating `latest` images); the port is checked with the image's own Python.
- The collector's `docker_stats` receiver needs the host's container socket; the collector gets no host access and runs without that receiver.
- The order confirmation's rows render without the `data-cy="checkout-item"` test id their source declares: a testability defect. Tests find the confirmation by its heading and each product by its name.
