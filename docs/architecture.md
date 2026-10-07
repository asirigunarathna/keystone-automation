# Architecture

## Goals

1. **Stable base** — the core contract does not change per client or per project.
2. **Evolvable capabilities** — modules can be added, upgraded, deprecated and retired independently.
3. **Plug-and-use per client** — client-specific code never leaks into the shared IP.
4. **Functional and non-functional** — the same foundation hosts UI, API and later perf/a11y/security.

## Layers

```mermaid
flowchart TB
  subgraph Clients["clients/&lt;name&gt; — per-client, disposable"]
    C1[config · pages · schemas · tests]
  end
  subgraph Public["src/index.ts — public API (@framework)"]
    P[test · expect · base classes · helpers]
  end
  subgraph Modules["src/modules — capabilities, versioned, lifecycle-managed"]
    W[web] --- A[api] --- F[future: perf · a11y · security · visual]
  end
  subgraph Core["src/core — stable contract"]
    K[config · module registry · lifecycle · logger · errors]
  end
  Clients --> Public --> Modules --> Core
```

Dependency rules (enforced by ESLint `no-restricted-imports`):

| Layer   | May import              |
| ------- | ----------------------- |
| core    | external libraries only |
| modules | `@core`                 |
| clients | `@framework` only       |

## Core contract

- **Configuration**: client defaults → client environment → process env / `.env`. Validated with zod; invalid config fails before any test runs.
- **Module registry**: every capability declares `name`, semver `version`, `status`, `description`, and `replacedBy` when deprecated/retired. `useModule()` guards every use.
- **Errors**: `FrameworkError` with stable `code`s (`CONFIG_*`, `MODULE_*`, `API_*`).
- **Versioning**: `CORE_API_VERSION` follows semver. Breaking change ⇒ ADR + major bump.

## Module lifecycle

| Status       | Behaviour                                       |
| ------------ | ----------------------------------------------- |
| experimental | usable; API may change in minor versions        |
| stable       | semver-guaranteed                               |
| deprecated   | usable; warns once per run with the replacement |
| retired      | throws `MODULE_RETIRED` naming the replacement  |

Clients can also switch a module off: `modules: { web: { enabled: false } }`.

## Roadmap (candidate modules)

| Module       | Type           | Likely basis                       |
| ------------ | -------------- | ---------------------------------- |
| a11y         | non-functional | @axe-core/playwright               |
| perf         | non-functional | k6 or Artillery + API timings      |
| visual       | functional     | Playwright snapshots               |
| security     | non-functional | OWASP ZAP baseline                 |
| data         | support        | factories / fixtures for test data |
| auth-session | support        | storageState reuse per role        |
| mobile       | functional     | Appium / device emulation          |
