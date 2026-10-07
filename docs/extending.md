# Extending

## Add a client

1. `npm run new:client -- <name>`
2. Set URLs per environment in `clients/<name>/client.config.ts`.
3. Put secrets in `clients/<name>/.env.<env>` (git-ignored).
4. Add page objects (`extends BasePage`), schemas (`z.object`) and tests (`import { test, expect } from '@framework'`).
5. Client-specific fixtures: `export const test = base.extend({ ... })` inside the client folder — e.g. override `apiAuth` with `bearerToken(...)`.

## Add a module

1. Create `src/modules/<name>/` with `module.ts` (`defineModule({...status: 'experimental'})`), implementation, `fixtures.ts` (call `useModule` in fixtures) and `index.ts`.
2. Import only from `@core`.
3. Compose its `test` in `src/index.ts` via `mergeTests` and export its public types.
4. Add settings to `src/core/config/schema.ts` **only** as optional fields (non-breaking).
5. Add self-tests under `tests/core` and a demo usage in `clients/demo`.
6. Promote to `stable` once its API is settled; record it in `CHANGELOG.md`.

## Add an adapter

1. Pick the port: `reporter`, `notifier`, `secrets`, `ci`, `artifact-store` or `agent` (`src/core/ports/contracts.ts`).
2. Shared: `src/adapters/<kind>/<name>/index.ts`, exported from `src/adapters/index.ts`. Client-only: `clients/<name>/adapters/`, imported from the client config.
3. `defineAdapter({ name, kind, version, status: 'experimental', description, create: ({ options, secrets, log }) => port })`. Import only from `@core` (`@framework` for client adapters).
4. Read credentials through `secrets.get(...)`, never from config files.
5. Turn it on in client config: `adapters: { '<name>': { options: { ... } } }`.
6. Add self-tests under `tests/core`. Adapters deprecate and retire like modules.

## Emit metrics from a module

Call `attachMetric(testInfo, { name, value, unit, budget })` inside a fixture or test; the run lifecycle lifts it into the case result, and `isOverBudget` evaluates budgets.

## Deprecate / retire a module

1. Set `status: 'deprecated'`, `replacedBy: '<new>'`; bump minor version; changelog entry.
2. After clients migrate, set `status: 'retired'` (keeps a clear error for stragglers).
3. Remove the code in the next major release.

## Change the core

Backward-compatible additions: minor bump. Anything breaking: write an ADR in `docs/adr/`, bump `CORE_API_VERSION` major, provide a migration note.
