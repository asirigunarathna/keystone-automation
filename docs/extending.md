# Extending

## Add a client

1. `npm run new:client -- <name>` (on the `<name>-dev` branch, see [branching.md](branching.md))
1. Select modules and adapters in `clients/<name>/keystone.json`.
1. Set URLs per environment in `clients/<name>/client.config.ts`.
1. Put secrets in `clients/<name>/.env.<env>` (git-ignored).
1. Add page objects (`extends BasePage`), schemas (`z.object`) and tests (`import { test, expect } from '@framework'`).
1. Client-specific fixtures: `export const test = base.extend({ ... })` inside the client folder — e.g. override `apiAuth` with `bearerToken(...)`.

## Add a module

1. Create `src/modules/<name>/` with `module.ts` (`defineModule({...status: 'experimental'})`), implementation, `fixtures.ts` (call `useModule` in fixtures) and `index.ts`.
2. Import only from `@core`.
3. Keep its public API (including `test`) in its `index.ts`, and add it to `src/index.ts` (one import line plus one `export *` line, the shape `scripts/lib/compose-index.mjs` produces).
4. Add settings to `src/core/config/schema.ts` **only** as optional fields (non-breaking).
5. Add self-tests under `tests/core` and a demo usage in `clients/demo`.
6. Promote to `stable` once its API is settled; record it in `CHANGELOG.md`.

## Deprecate / retire a module

1. Set `status: 'deprecated'`, `replacedBy: '<new>'`; bump minor version; changelog entry.
2. After clients migrate, set `status: 'retired'` (keeps a clear error for stragglers).
3. Remove the code in the next major release.

## Change the core

Backward-compatible additions: minor bump. Anything breaking: write an ADR in `docs/adr/`, bump `CORE_API_VERSION` major, provide a migration note.
