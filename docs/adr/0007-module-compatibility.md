# 0007 — Module compatibility and version pinning

- Status: accepted
- Date: 2026-10-07

## Context

Modules are added, upgraded and retired on their own release cadence, while the core moves slowly. Without a declared contract, a module built against newer core API fails deep inside a test, and a major module upgrade lands on every client at once.

## Decision

- A module descriptor declares `coreApi`, a semver range of `CORE_API_VERSION` it is built against. `defineModule` rejects it with `MODULE_INCOMPATIBLE` when the running core is outside that range. Retired modules are exempt, so they keep explaining themselves after a core major.
- Client config may pin a module range: `modules: { <name>: { version: '^1.0.0' } }`. `useModule` fails with `MODULE_VERSION_MISMATCH` when the registered module is outside it.
- Range matching is a small built-in subset of semver (exact, `^`, `~`, comparators, `||`), so the core takes no new dependency.
- `coreApi` is optional in the type to keep the change backward compatible; every module in `src/modules` declares it, and a self-test checks that.

## Consequences

- Add, upgrade and retire are edits to a module's own descriptor; the core and registry do not change.
- Incompatibility surfaces at registration, before any test runs, with a message naming both versions.
- A client opts into a module's next major by widening its pin.
