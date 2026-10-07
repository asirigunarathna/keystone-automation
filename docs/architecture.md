# Keystone architecture

## Goals

1. **Stable base** — the core contract does not change per client or per engagement.
2. **Evolvable capabilities** — modules can be added, upgraded, deprecated and retired independently.
3. **Plug-and-use per client** — client-specific code never leaks into the shared IP.
4. **Functional and non-functional** — one foundation hosts web, mobile, API, performance, responsiveness and rendering checks.
5. **Fits any client ecosystem** — CI, reporting, secrets and AI agents attach through adapters; the core never learns a client's stack.

## Layers

```mermaid
flowchart TB
  subgraph Clients["clients/&lt;name&gt; — per engagement, disposable"]
    C1[config · pages · schemas · tests · client adapters]
  end
  subgraph Public["src/index.ts — public API (@framework)"]
    P[test · expect · base classes · helpers · adapter contracts]
  end
  subgraph Adapters["src/adapters — integrations, versioned"]
    AD[ci · reporters · notifiers · secrets · agents]
  end
  subgraph Modules["src/modules — capabilities, versioned, lifecycle-managed"]
    W[web] --- A[api] --- M[mobile] --- PF[perf] --- R[responsive] --- RN[render]
  end
  subgraph Core["src/core — stable contract"]
    K[config · module registry · lifecycle · ports · results model · logger · errors]
  end
  Clients --> Public
  Public --> Modules
  Public --> Adapters
  Modules --> Core
  Adapters --> Core
```

Dependency rules (enforced by ESLint `no-restricted-imports`):

| Layer    | May import              |
| -------- | ----------------------- |
| core     | external libraries only |
| modules  | `@core`                 |
| adapters | `@core`                 |
| clients  | `@framework` only       |

Modules never import adapters and adapters never import modules; both talk through core contracts.

## Core contract

- **Configuration**: client defaults → client environment → process env / `.env`. Validated with zod; invalid config fails before any test runs.
- **Module registry**: every capability declares `name`, semver `version`, `status`, `description`, and `replacedBy` when deprecated/retired. `useModule()` guards every use.
- **Ports (extension points)**: typed interfaces the core owns and adapters implement — `Reporter`, `Notifier`, `SecretsProvider`, `CiContext`, `ArtifactStore`, `AgentToolset`. Adding a port is a minor change; changing one is a major change.
- **Results model**: one normalized, versioned result schema (suite, layer, case, status, timings, metrics, artifacts). Every module emits it; every reporter and agent consumes it. This is the seam that keeps integrations independent of the test runner.
- **Run lifecycle**: `created → running → finished`. A runner bridge (`src/runner/playwright-reporter.ts`) feeds each finished case into the run; the run calls CI, artifact-store, reporter, notifier and agent adapters at fixed points and records adapter failures as diagnostics instead of failing the run.

Contracts in code: `src/core/results` (results model), `src/core/ports` (adapter API), `src/core/run` (lifecycle), `src/core/module` (module API). See [ADR 0004](adr/0004-core-contracts.md).

- **Errors**: `FrameworkError` with stable `code`s (`CONFIG_*`, `MODULE_*`, `ADAPTER_*`, `API_*`).
- **Versioning**: `CORE_API_VERSION` follows semver. Breaking change ⇒ ADR + major bump.

## Module lifecycle

| Status       | Behaviour                                       |
| ------------ | ----------------------------------------------- |
| experimental | usable; API may change in minor versions        |
| stable       | semver-guaranteed                               |
| deprecated   | usable; warns once per run with the replacement |
| retired      | throws `MODULE_RETIRED` naming the replacement  |

Clients can also switch a module off: `modules: { web: { enabled: false } }`. Adapters follow the same lifecycle and are switched on per client: `adapters: { 'json-results': { options: { outputFile: 'reports/run.json' } } }`.

## Capability map

| Module     | Type           | Basis                                         | Status  |
| ---------- | -------------- | --------------------------------------------- | ------- |
| web        | functional     | Playwright (reference module pattern)         | built   |
| api        | functional     | Playwright `APIRequestContext` + zod/OpenAPI  | built   |
| api-layers | functional     | L0 stability → L4 business, OpenAPI-driven    | planned |
| mobile     | functional     | Appium (native) · Playwright emulation (web)  | planned |
| perf       | non-functional | k6 for load; API timing budgets in-suite      | planned |
| responsive | non-functional | Playwright viewport matrix + layout asserts   | planned |
| render     | non-functional | Web Vitals / Navigation Timing via Playwright | planned |
| a11y       | non-functional | @axe-core/playwright                          | planned |
| visual     | functional     | Playwright snapshots                          | planned |
| data       | support        | factories / fixtures for test data            | planned |
| auth       | support        | storageState reuse per role                   | planned |

### API layers (carried over from qa-automation-2.0)

| Layer | Name      | Generated | Purpose                                                     |
| ----- | --------- | --------- | ----------------------------------------------------------- |
| L0    | Stability | yes       | Every endpoint responds and does not crash                  |
| L1    | Coverage  | yes       | Documented surface is reachable                             |
| L2    | Contract  | yes       | Responses match OpenAPI; 5xx/undocumented status/drift fail |
| L3    | Module    | no        | Resource behaviour: positive, negative, boundary            |
| L4    | Business  | no        | Multi-step journeys                                         |

Generation reads the client's OpenAPI spec at run time from `clients/<name>`; nothing generated is committed to `src/`.

## Integration layer

### CI

The framework runs as `npx playwright test` plus a run plan. Each CI system gets a thin adapter that maps its environment to `CiContext` (branch, commit, trigger, run URL) and a template under `templates/ci/<system>`. Which suites run per trigger lives in client config (`clients/<name>/run-policy`), not in workflow files.

Targets: GitHub Actions, Azure DevOps, GitLab CI, Jenkins, Bitbucket Pipelines.

### Reporting and notification

Reporters consume the results model: HTML, JUnit (universal CI ingestion), Allure, issue bundles for Jira/Azure Boards, Slack/Teams summaries. Clients choose sinks in config; secrets come from `SecretsProvider` (env, Vault, AWS/Azure/GCP secret managers).

### AI agents

The framework exposes itself to agents, never the reverse; the core holds no model, vendor or prompt.

- **MCP server** (`src/adapters/agents/mcp`): tools such as `list_suites`, `run_suite`, `get_results`, `get_failure_context`, `get_artifact`, `list_modules`. Any MCP-capable client (Claude, Copilot, Cursor, a client's in-house agent) connects without framework changes.
- **Agent-facing artifacts**: failure context bundles (request, response, trace, screenshot, DOM snapshot) in the results model so agents can triage and propose fixes.
- **Agent-assisted authoring** (optional per client): generate page objects, API payloads or test drafts into `clients/<name>` for review. Outputs never land in `src/`.
- **Guardrails**: read-only tools by default; mutating tools (run against prod, write files) require explicit client config; every agent action is logged in the results model.

## Engagement model

1. `npm run new:client -- <name>` scaffolds `clients/<name>` from `_template`.
2. Configure environments, enable modules, choose adapters.
3. Write client pages, schemas and tests against `@framework`.
4. Drop in the CI template for the client's system.
5. Core and module upgrades are pulled in by version; client folders never fork the core.

Delivery options: keep clients in this repo (internal use), or publish the core as a versioned package (`@asirigunarathna/keystone-core`) and give each client its own repo that depends on it, so client repos never contain the IP source.
