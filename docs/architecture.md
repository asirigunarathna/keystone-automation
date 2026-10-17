# Keystone architecture

## Goals

1. **Stable base** — the core contract does not change per client or per engagement.
2. **Evolvable capabilities** — modules can be added, upgraded, deprecated and retired independently.
3. **Plug-and-use per client** — client-specific code never leaks into the shared IP.
4. **Functional and non-functional** — one foundation hosts web, mobile, API, performance, responsiveness and rendering checks.
5. **Fits any client ecosystem** — CI, reporting, secrets and AI agents attach through adapters; the core never learns a client's stack.

## Layers

Animated overview: [diagrams/architecture.svg](diagrams/architecture.svg) (spec: `diagrams/architecture.archgram.yaml`, rebuild with `npx archgram@0.6.1 build`).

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
- **Module registry**: every capability declares `name`, semver `version`, `status`, `description`, the `coreApi` range it is built against, and `replacedBy` when deprecated/retired. Registration rejects a module whose `coreApi` excludes the running core; `useModule()` guards every use and enforces the version range a client pins in config. Adding, upgrading or retiring a module never edits the core ([ADR 0007](adr/0007-module-compatibility.md)).
- **Ports (extension points)**: typed interfaces the core owns and adapters implement — `Reporter`, `Notifier`, `SecretsProvider`, `CiContext`, `ArtifactStore`, `AgentToolset`, `DeviceCloud` (core 1.15.0), `Mailbox` (core 1.18.0). Adding a port is a minor change; changing one is a major change.
- **Results model**: one normalized, versioned result schema (suite, layer, case, status, timings, metrics, artifacts). Every module emits it; every reporter and agent consumes it. This is the seam that keeps integrations independent of the test runner.
- **Run lifecycle**: `created → running → finished`. A runner bridge (`src/runner/playwright-reporter.ts`) feeds each finished case into the run; the run calls CI, artifact-store, reporter, notifier and agent adapters at fixed points and records adapter failures as diagnostics instead of failing the run.

Contracts in code: `src/core/results` (results model), `src/core/ports` (adapter API), `src/core/run` (lifecycle), `src/core/module` (module API). See [ADR 0006](adr/0006-core-contracts.md).

- **Errors**: `FrameworkError` with stable `code`s (`CONFIG_*`, `MODULE_*`, `ADAPTER_*`, `API_*`).
- **Versioning**: `CORE_API_VERSION` follows semver. Breaking change ⇒ ADR + major bump.

## Module lifecycle

| Status       | Behaviour                                       |
| ------------ | ----------------------------------------------- |
| experimental | usable; API may change in minor versions        |
| stable       | semver-guaranteed                               |
| deprecated   | usable; warns once per run with the replacement |
| retired      | throws `MODULE_RETIRED` naming the replacement  |

Clients can also switch a module off: `modules: { web: { enabled: false } }`, or pin its version: `modules: { web: { version: '^1.0.0' } }`. Adapters may declare `coreApi` too. Adapters follow the same lifecycle and are switched on per client: `adapters: { 'json-results': { options: { outputFile: 'reports/run.json' } } }`.

## Capability map

| Module     | Type           | Basis                                         | Status                     |
| ---------- | -------------- | --------------------------------------------- | -------------------------- |
| web        | functional     | Playwright (reference module pattern)         | built                      |
| api        | functional     | Playwright `APIRequestContext` + zod/OpenAPI  | built                      |
| api-layers | functional     | L0 stability → L4 business, OpenAPI-driven    | built (experimental)       |
| mobile     | functional     | Appium (native) · Playwright emulation (web)  | planned                    |
| perf       | non-functional | k6 for load; API timing budgets in-suite      | planned                    |
| responsive | non-functional | Playwright viewport matrix + layout asserts   | built (experimental, lens) |
| render     | non-functional | Web Vitals / Navigation Timing via Playwright | built (experimental, lens) |
| a11y       | non-functional | @axe-core/playwright                          | built (experimental, lens) |
| visual     | functional     | Playwright snapshots                          | built (experimental, lens) |
| data       | support        | factories / fixtures for test data            | planned                    |
| auth       | support        | storageState reuse per role (`auth-session`)  | built (experimental)       |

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

Reporters consume the results model: HTML, JUnit (universal CI ingestion), Allure, issue bundles for Jira/Azure Boards, Slack/Teams summaries. Clients choose sinks in config; secrets come from `SecretsProvider` (env, Vault, AWS/Azure/GCP secret managers). Every integration category offers an open-source or free option ([ADR 0017](adr/0017-open-source-options.md), `catalogue/integrations.json`).

### AI agents

The framework exposes itself to agents, never the reverse; the core holds no model, vendor or prompt.

- **MCP server** (`scripts/mcp-server.mjs`, built): read-only tools `keystone_summary`, `keystone_failures`, `keystone_traceability`, `keystone_list_tests`; `keystone_run` only when the owner allows it (ADR 0011). Any MCP-capable assistant connects without framework changes ([agents.md](agents.md)).
- **Agent-facing artifacts**: failure context bundles (request, response, trace, screenshot, DOM snapshot) in the results model so agents can triage and propose fixes.
- **Agent-assisted authoring** (optional per client): generate page objects, API payloads or test drafts into `clients/<name>` for review. Outputs never land in `src/`.
- **Guardrails**: read-only tools by default; mutating tools (run against prod, write files) require explicit client config; every agent action is logged in the results model.

### Adapters

| Adapter                                                                                                                                        | Port         | Status                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------ |
| reporters/agent-summary                                                                                                                        | reporter     | always on                      |
| reporters/json                                                                                                                                 | reporter     | experimental                   |
| ci/github-actions                                                                                                                              | ci           | experimental                   |
| agents/mcp                                                                                                                                     | agent        | built (scripts/mcp-server.mjs) |
| notifiers/slack, teams                                                                                                                         | notifier     | planned                        |
| device-clouds/browserstack, saucelabs, lambdatest                                                                                              | device-cloud | experimental (#116, #27)       |
| test-management/kiwi-tcms, testlink (open source), qase (free plan), xray, testrail, azure-test-plans                                          | reporter     | experimental (#117)            |
| mailboxes/mailpit, mailosaur                                                                                                                   | mailbox      | experimental (#260)            |
| secrets/hashicorp-vault (OpenBao), infisical, macos-keychain, bitwarden, onepassword, aws-secrets-manager, azure-key-vault, gcp-secret-manager | secrets      | experimental (#32, #461)       |
| data-sources/postgres, mysql, mongodb                                                                                                          | data-source  | experimental (#118)            |
| notifiers/mattermost, ntfy, webhook                                                                                                            | notifier     | experimental (#461)            |
| ci/gitea-actions (Gitea, Forgejo)                                                                                                              | ci           | experimental (#461)            |
| ci/azure-devops, gitlab                                                                                                                        | ci           | planned                        |

## Target and current implementation

|                | Target (tool-flexible)                                              | Current                                                                                              |
| -------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Runners        | Playwright, Cypress, Selenium/WebDriver, Appium, k6… per engagement | Playwright for UI and API; others planned through runner bridges (#71–#73) and results import (#199) |
| Results        | One results model from every tool                                   | Produced by the Playwright runner bridge                                                             |
| Non-functional | Lenses over the same journeys                                       | Page-ready and API timing budgets; render, a11y and responsive lenses built (#74)                    |
| Agents         | Any MCP-capable assistant, supervised                               | MCP server built; AI features only through the supervised gateway (#279, planned)                    |

The core contracts (config, lifecycle, results model, ports, rules) are runner-neutral; Playwright coupling lives in `src/runner` and module fixtures, which is where other runners plug in. Bridge contract and capability matrix per runner: [ADR 0014](adr/0014-runner-neutral-engine.md). Every recognised tool is a peer and the best ideas of each are carved into the engine for all tools in the branch, measured by parity levels P0–P4 ([ADR 0019](adr/0019-tool-parity-carved-engine.md), [capabilities](product/capabilities.md)); the tools named in the tables above are Keystone's recommendations for new work.

## Any stack under test

The core is runner-agnostic config, lifecycle, results and adapters; each technology is a module. Coverage grows by adding modules, not by changing the core.

| System under test                      | Module (planned unless built)                   | Basis                                   |
| -------------------------------------- | ----------------------------------------------- | --------------------------------------- |
| Web apps (any frontend framework)      | `web` (built), `responsive`, `render`, `visual` | Playwright                              |
| REST / OpenAPI                         | `api` (built), `api-layers`                     | Playwright request + zod / OpenAPI      |
| GraphQL, gRPC                          | `graphql`, `grpc`                               | Playwright request · `@grpc/grpc-js`    |
| Event-driven (Kafka, SQS, Service Bus) | `messaging`                                     | client libraries behind one interface   |
| Native / hybrid mobile                 | `mobile`                                        | Appium (WebdriverIO)                    |
| Desktop (Electron, Windows)            | `desktop`                                       | Playwright Electron · WinAppDriver      |
| Data and databases                     | `data`                                          | factories + SQL/NoSQL checks            |
| Performance and load                   | `perf`                                          | k6                                      |
| Accessibility, security                | `a11y`, `security`                              | axe-core · OWASP ZAP baseline           |
| AI / LLM features of the product       | `ai-eval`                                       | golden sets, rubric scoring, guardrails |

## Sustainability

Lean execution is the default and ships with every export: compact agent summaries, changed-only PR runs, early stop, bounded retries, failure-only artifacts, quarantine for flaky tests. See [sustainability.md](sustainability.md).

## Engagement model and delivery

1. Assess the client's estate (`npx keystone assess`) and build their profile with the guided CLI (`npm run ks -- client new`).
2. Record the delivery (`npm run ks -- delivery init --client <name> --profile profile.json`).
3. The client's team configures environments in `client.config.ts` and finishes the generated scaffolds into tests against `@framework`, in their own repository and branches.
4. Their CI runs Keystone's shared gates; heavy runs stay local or on their own runners (`KEYSTONE_RUNNER`).
5. `npm run ks -- delivery release` records a versioned client delivery and `delivery build --repo <dir>` generates the client framework repository on `@keystone/runtime`, which carries the rule base and catalogue data sealed (ADR 0015, 0022); client strategies list only applicable rule IDs and why each applies. Upgrades raise the library version.
6. The published library is locked (ADR 0016): minified without source maps, and it runs only with a valid client licence (`keystone.licence`, Ed25519-signed, verified offline at run start). Owner runbook: [licence.md](licence.md).

The client repository never receives IP history, unselected modules or other clients' work. A versioned package (`@asirigunarathna/keystone-core`) is the next step once more than a few clients run in parallel.
