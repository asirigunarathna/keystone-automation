# Extending

## Add a client

**Preferred: generate it from a profile.** Describe the client's needs and wants in a profile (`catalogue/profile.example.json` shows every field), then:

```bash
npm run ks -- init --profile <profile.json>
```

The generator applies the QA/QE rule base and the capability catalogue and writes `clients/<name>/`: domain folders with `.scaffold.ts` starters (not run until renamed to `.spec.ts`), `client.config.ts`, `keystone.json` and `TEST-STRATEGY.md` (applicable rules, test matrix, tools with reasons, gaps). It is deterministic and safe to re-run: hand-written files are never overwritten.

The profile's `plan` carries the planning data the rules check: lifecycle and QA operating model, test approaches, the product risk register (likelihood, impact, owner, mitigation), entry criteria, exit criteria as [KPI](kpis.md) targets, an in-or-out decision for every ISO/IEC 25010:2023 characteristic, supported platforms, roles, KPIs and estimation. The strategy renders it and lists **planning gaps** per rule; `--strict` fails while any `must` rule's data is missing, so use it before handing a strategy to the client.

Manual alternative:

1. `npm run new:client -- <name>` (on the `<name>-dev` branch, see [branching.md](branching.md))
1. Select modules and adapters in `clients/<name>/keystone.json`.
1. Set URLs per environment in `clients/<name>/client.config.ts`.
1. Put secrets in `clients/<name>/.env.<env>` (git-ignored).
1. Add page objects (`extends BasePage`), schemas (`z.object`) and tests (`import { test, expect } from '@framework'`).
1. Tag every test per [ADR 0009](adr/0009-tags-suites-and-layers.md): at least one suite tag (`@smoke`, `@sanity`, `@regression`, `@e2e`, `@feature:<name>`), plus `@domain:<name>`, `@layer:L0`–`L4`, `@req:<id>`, `@ac:<req>/AC-<n>`, `@tc:<id>` where they apply. Unknown or missing tags fail the test before it runs.
1. Client-specific fixtures: `export const test = base.extend({ ... })` inside the client folder — e.g. override `apiAuth` with `bearerToken(...)`.

## Add a module

`src/modules/web` is the reference module; mobile, perf, responsive and render follow the same shape.

| File          | Role                                                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `module.ts`   | `defineModule({ name, version, coreApi, status: 'experimental', description })` — registers with the lifecycle; `coreApi` is the core range it needs, e.g. `^1.2.0` |
| `settings.ts` | zod schema for `modules.<name>` options plus a resolver that throws `<NAME>_*` `FrameworkError`s                                                                    |
| `projects.ts` | Playwright projects the module contributes, with `metadata: { module, layer }` for the results model                                                                |
| `fixtures.ts` | a config fixture that calls `useModule` once, then the capability fixtures built on it                                                                              |
| `index.ts`    | the module's public surface                                                                                                                                         |

1. Import only from `@core`.
2. Own your options: parse `config.modules.<name>` with your own schema (accept the core-owned keys `enabled` and `version`) rather than widening `src/core/config/schema.ts`. Touch the core schema only for connection settings shared across modules, and only as optional fields.
3. Report through the results model, never through Playwright directly: `attachMetric(testInfo, ...)` for measurements (name them `<module>.<metric>`), file attachments named after an `ARTIFACT_KINDS` entry for evidence (`dom`, `har`, `log`, ...). Attach by `path`; the runner bridge carries only file attachments into the results model.
4. Keep its public API (including `test`) in its `index.ts`, and add it to `src/index.ts` (one import line plus one `export *` line, the shape `scripts/lib/compose-index.mjs` produces). Add its projects to `playwright.config.ts` behind `hasModule('<name>')`, so client exports without the module still load.
5. Self-tests under `tests/modules/<name>` that run offline (`page.route` instead of real sites), and a demo usage in `clients/demo`. `tests/core` is copied into every client export, so module tests stay out of it.
6. Promote to `stable` once its API is settled; bump `version` on every change to its surface and record it in `CHANGELOG.md`.

## Add an adapter

1. Pick the port: `reporter`, `notifier`, `secrets`, `ci`, `artifact-store` or `agent` (`src/core/ports/contracts.ts`).
2. Shared: `src/adapters/<kind>/<name>/index.ts`, exported from `src/adapters/index.ts`. Client-only: `clients/<name>/adapters/`, imported from the client config.
3. `defineAdapter({ name, kind, version, status: 'experimental', description, create: ({ options, secrets, log }) => port })`. Import only from `@core` (`@framework` for client adapters).
4. Read credentials through `secrets.get(...)`, never from config files.
5. Turn it on in client config: `adapters: { '<name>': { options: { ... } } }`.
6. Add self-tests under `tests/core`. Adapters deprecate and retire like modules.

## Emit metrics from a module

Call `attachMetric(testInfo, { name, value, unit, budget })` inside a fixture or test; the run lifecycle lifts it into the case result, and `isOverBudget` evaluates budgets.

## Upgrade a module

1. Change the module's code and bump its `version` by semver: patch for fixes, minor for additions, major for breaking changes. Record it in `CHANGELOG.md`.
2. If it now relies on newer core API, raise `coreApi` (e.g. `^1.3.0`); registration fails with `MODULE_INCOMPATIBLE` on an older core.
3. Clients that need to stay on a line pin it: `modules: { web: { version: '^1.0.0' } }`. A module outside the pinned range fails with `MODULE_VERSION_MISMATCH` before any test runs, so a major upgrade is opted into per client, not pushed onto it.
4. A breaking replacement under a new name follows the deprecate path below instead.

## Deprecate / retire a module

1. Set `status: 'deprecated'`, `replacedBy: '<new>'`; bump minor version; changelog entry.
2. After clients migrate, set `status: 'retired'` (keeps a clear error for stragglers).
3. Remove the code in the next major release.

## Change the core

Backward-compatible additions: minor bump. Anything breaking: write an ADR in `docs/adr/`, bump `CORE_API_VERSION` major, provide a migration note.
