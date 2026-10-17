# Keystone

One test automation IP for every client engagement: a **stable core**, **pluggable capability modules**, **integration adapters** and **isolated client workspaces**. Built on Playwright + TypeScript.

## Goal

Deliver a single, reusable test automation foundation that is customized per client without ever forking or changing its core.

- **One core, never forked** — the core contract stays the same across every engagement; changes are backward compatible and versioned.
- **Modular capabilities** — each capability is a versioned module that can be added, upgraded, deprecated and retired independently.
- **Functional and non-functional** — web, mobile and API functional testing; performance, responsiveness and page-render timing on the same foundation.
- **Fits any client stack** — CI, reporting, secrets and AI agents attach through adapters, so a solution is built around each client's portfolio without exposing or compromising the IP.

## Context

Every engagement brings different applications, environments, CI systems and, increasingly, AI tooling. Rebuilding a framework per client wastes effort and lets quality drift; customizing a shared one by editing its base breaks every other client.

Keystone separates what never changes (the core contract) from what evolves (capability modules and adapters) and from what belongs to a client (`clients/<name>`). It builds on lessons from an earlier Cypress framework (OpenAPI-driven L0–L4 API layers, policy-driven CI runs, issue bundles, an MCP server for agents) while removing client-specific code from the shared layer. Playwright with TypeScript is the starting runtime for web and API; mobile and non-functional modules follow the same lifecycle.

## What exists today (and what is planned)

Keystone's **target** is tool-flexible: any client stack, any test type, chosen per engagement. Its **current** implementation runs on Playwright + TypeScript.

| Built                                                                                                                                             | Status       |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Stable core: config, module lifecycle, results model, ports, run lifecycle, tag taxonomy, run policy, known failures, QA/QE rule base             | core 1.7.0   |
| Modules: `web` (UI, locators, page-ready metric), `api` (typed client, contracts, timings, redacted evidence)                                     | stable       |
| Modules: `api-layers` (L0–L2 from OpenAPI), `auth-session` (sign in once per role); lenses `render`, `a11y`, `responsive`, `visual` over journeys | experimental |
| Framework generator (profile → client framework + test strategy), client export, proving ground                                                   | built        |
| Local-first execution (OrbStack/Docker/Podman), run CLI, pre-push gate, MCP server for agents                                                     | built        |
| Traceability (requirement → case → step, expected vs actual), flaky detection, test-quality and locator lint, PII check                           | built        |

Planned and tracked on the [board](https://github.com/users/asirigunarathna/projects/1): non-functional lenses (performance, render, accessibility, visual, security), mobile, Cypress/Selenium runner bridges and results import, notifiers, more CI and secrets adapters, packaging. Until a capability is built, the generated `TEST-STRATEGY.md` lists it as a gap with its card.

![npm test runs client tests through the public API and capability modules into the stable core; results flow through a runner bridge and the core's ports to adapters, and a lean summary reaches CI and agents](docs/diagrams/architecture.svg)

## Quick start

```bash
npm ci
npx playwright install chromium
npm test                 # framework self-tests + demo client (web + api)
npm run test:smoke       # @smoke only
npm run report           # open HTML report
```

## Run against a client / environment

```bash
CLIENT=demo TEST_ENV=staging npm test
BROWSERS=chromium,firefox,webkit npm run test:web
WEB_BASE_URL=https://qa.example.com npm run test:web   # one-off override
```

## Onboard a new client

```bash
npm run new:client -- acme
# edit clients/acme/client.config.ts, add pages/, schemas/, tests/
CLIENT=acme npm test
```

## Layout

```
src/
  core/            Stable contract: config, module registry & lifecycle, logging, errors
  modules/
    web/           BasePage, BaseComponent, openPage fixture
    api/           ApiClient, auth strategies, schema contracts, timings
  adapters/
    reporters/     agent-summary (compact results for agents), json (full results model)
    ci/            github-actions (CI context)
  runner/          Playwright bridge feeding the core run lifecycle and adapters
  index.ts         Public API ("@framework") — the only thing clients import
clients/
  _template/       Scaffold for new clients
  demo/            Reference client (TodoMVC + JSONPlaceholder)
scripts/           generator, deliveries, tools, hooks
tests/core/        Tests of the framework itself (ship with every client export)
tests/modules/     Module self-tests (IP repo only)
docs/              Architecture, branching, sustainability, ADRs, extension guide
AGENTS.md          Rules for contributors and coding agents
```

## Commands

| Command                    | Purpose                                                        |
| -------------------------- | -------------------------------------------------------------- |
| `npm run verify`           | lint + typecheck + all tests                                   |
| `npm run test:core`        | framework self-tests only                                      |
| `npm run test:web/api`     | one capability                                                 |
| `npm run test:changed`     | only specs affected by the diff vs `origin/dev`                |
| `npm run new:client`       | scaffold a client from template                                |
| `npm run ks -- delivery …` | versioned client deliveries on the Keystone library (ADR 0015) |

Reports: `reports/summary.md` (read this first), `reports/html`, `reports/junit.xml`, traces on failure in `reports/artifacts`.

Roadmap and status: the [board](https://github.com/users/asirigunarathna/projects/1) and its readme, kept current automatically; `npm run roadmap` writes the same view to `docs/roadmap.md` locally. Every piece of work has a card (`npm run board -- card …`).

Branches flow `dev → stage → main`; each client's framework lives in its own repository on the published library (ADR 0015). See [docs/rules.md](docs/rules.md) (the QA/QE rule base), [docs/execution.md](docs/execution.md), [docs/work-policy.md](docs/work-policy.md), [docs/test-architecture.md](docs/test-architecture.md), [docs/branching.md](docs/branching.md), [docs/sustainability.md](docs/sustainability.md), [docs/architecture.md](docs/architecture.md) and [docs/extending.md](docs/extending.md).
