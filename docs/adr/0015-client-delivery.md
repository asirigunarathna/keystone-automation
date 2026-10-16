# 0015 — Client delivery: versioned client release candidates, test packs and a rule engine

- Status: accepted (direction set by the owner, 2026-10-09)
- Date: 2026-10-09
- Supersedes: client branches in the IP repository and source exports (ADR 0005, `docs/branching.md` client track)
- Rule-data distribution amended by ADR 0021.

## Context

Clients differ: what one needs, another never uses. Keystone must turn each client's needs and wants into a tailored framework, track what each client received as a versioned release, and give the client's testers a platform to complete every test level and type with reuse and maintainability built in. Client branches and source exports in the IP repository do not meet this.

## Decision

### 1. Client release candidates, versioned per client, in the Keystone repo

Each client has a delivery record in `deliveries/<client>/`:

| File            | Holds                                                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `profile.json`  | the client's needs and wants (input)                                                                                    |
| `delivery.json` | delivery version, Keystone library version range, generator and rule-base versions, selected test packs, rule decisions |
| `CHANGELOG.md`  | what each delivery version changed for the client                                                                       |

A delivery is tagged `delivery/<client>/vX.Y.Z`. It is reproducible: the same profile, generator and rule base produce the same scaffold. Client-written tests stay in the client's repository, never in the IP repository.

### 2. The client framework is a scaffold that depends on the Keystone library

The generator renders a **client framework scaffold** from `templates/client/`: the client's workspace (domains, ui definitions, flows, data, tests), configuration, pipeline and test strategy, with Keystone referenced as a versioned dependency (`@keystone/runtime`, imported as `@framework`). The scaffold contains no Keystone source.

### 3. Test packs generated from needs and wants

A **test pack** (`packs/<pack>.json`) is a reusable unit of test design: the capability and module it uses, the test levels and types it covers, the scaffolds it generates per domain, and the rules it applies. Examples: `web-journeys`, `api-contract` (L0–L2 from OpenAPI), `api-workflows` (L4), `accessibility`, `render`, `visual`, `mobile-web`, `performance-smoke`, `security-baseline`, `monitors`. The generator selects packs from the profile and generates them at a high level: one scaffold per journey, operation or page, tagged and traced, ready for testers to complete.

### 4. A rule engine to set up and customize

The rule base (`rules/*.json`) becomes an engine with explained decisions:

- **Select:** profile facts → packs, tools, run policy, budgets, lenses, gates. Every decision records the rule that made it.
- **Explain:** `ks rules explain` prints each decision with its rule and the fact that triggered it.
- **Customize:** the client framework carries `keystone.rules.json` to enable, disable or tune a rule with a reason and an owner; the engine applies it on regeneration and the strategy shows the deviation.

### 5. A platform for testers to finish the packs

- `ks pack add <pack>` and `ks case new --domain --level --type` scaffold more cases from pack templates.
- A **completion matrix** (domains × test levels × test types) shows scaffolds versus finished cases, so test leads see what remains.
- Reuse and maintainability are enforced, not hoped for: shared flows, factories and screen definitions per domain; generated code is regenerated, never edited; lint and test-quality gates on every change.

## Consequences

- `client:export` and client branches are retired; deliveries are generated and versioned instead.
- Keystone is published as a versioned library (#33, registry #58) before the first client delivery.
- The generator, packs and catalogue stay in the IP repository. The licensed runtime carries the versioned rule data; ADR 0021 governs its client-facing projection.
- The Acme rehearsal (#83) runs this model end to end: delivery v1.0.0, then two library upgrades without touching client-written tests.

## Implementation notes

- Library: `npm run build:runtime -- --pack` → `dist/keystone-runtime-<version>.tgz`; publishing waits for the registry decision (#58).
- Scaffold: `npm run ks -- init --profile <profile.json> --repo <dir> [--runtime <spec>]`.
- In a client framework, `playwright.config.ts` is `export default defineKeystoneConfig()` from `@keystone/runtime/playwright`; `@framework` maps to the library in `tsconfig.json`.
- Registry (#58): GitHub Packages, private. The library publishes as `@asirigunarathna/keystone-runtime` (GitHub Packages requires the account scope) from `.github/workflows/publish-runtime.yml` on each release tag; client frameworks depend on it through the alias `"@keystone/runtime": "npm:@asirigunarathna/keystone-runtime@^x.y.z"`, so client code never names the registry. Client repos read the registry token from `KEYSTONE_PACKAGES_TOKEN` (`.npmrc`), set as a CI secret and in testers' shells; a token with `read:packages` only. Moving to Cloudsmith or Artifactory later changes the alias target and `.npmrc`, not client code.
