# Branching and delivery

![A board card names a feat branch; the local pre-push gate precedes the PR into dev; a local pre-stage run precedes promotion to stage, where the proving ground and the release gate decide; GO or CONDITIONAL promotes to main as a tagged Keystone release, NO-GO blocks. Each client receives a versioned release candidate: a generated scaffold with test packs on the Keystone library.](diagrams/delivery.svg)

> **Client track ([ADR 0015](adr/0015-client-delivery.md)).** Client deliveries are versioned release candidates in `deliveries/<client>/`: `npm run ks -- delivery init`, then `delivery release --version x.y.z --notes …` per delivery (local tag `delivery/<client>/vX.Y.Z`), and `delivery build --repo <dir>` to produce the client framework repository on the Keystone library. Do not create `<client>-*` branches here or export Keystone source to a client.

Two tracks share one rule: changes flow **dev → stage → main**, newest to most stable, and only by pull request.

**Default branch: `dev`.** Card PRs target it, so GitHub links each PR to its cards (`Closes #n`) and closes them on merge; `main` is the release branch and carries the tags.

## Keystone IP

```mermaid
gitGraph
  commit id: "v0.2.0" tag: "v0.2.0"
  branch stage
  branch dev
  checkout dev
  branch feat/perf-module
  commit id: "perf module"
  checkout dev
  merge feat/perf-module
  checkout stage
  merge dev id: "RC"
  checkout main
  merge stage tag: "v0.3.0"
```

| Branch           | Purpose                                 | Receives PRs from   | Gate                                          |
| ---------------- | --------------------------------------- | ------------------- | --------------------------------------------- |
| `dev`            | integration; newest                     | `feat/*`, `fix/*`   | CI changed-specs + lint + typecheck           |
| `stage`          | release candidate                       | `dev` only          | full `npm run verify`                         |
| `main`           | released, stable; every merge is tagged | `stage`, `hotfix/*` | full verify + tag `vX.Y.Z`                    |
| `feat/*` `fix/*` | one change each, from `dev`             | —                   | squash-merged into `dev`                      |
| `hotfix/*`       | urgent fix, from `main`                 | —                   | merged to `main`, then main → `stage` → `dev` |

Rules:

- No direct pushes to `dev`, `stage`, `main`.
- Promotions (`dev → stage`, `stage → main`) use a merge commit so the branches stay aligned; features are squash-merged. A promotion PR is titled `chore: release X.Y.Z (dev → stage)` or `chore: release X.Y.Z (stage → main)` so the review check's conventional-prefix rule holds.
- Every promotion carries the release gate verdict (`npm run gate`, #276): NO-GO blocks it; CONDITIONAL needs the release owner to accept each listed risk in the release ticket.
- `main` is tagged on every merge (`vX.Y.Z`, SemVer of the package; `CORE_API_VERSION` moves independently and only for core changes).
- IP branches never contain real client folders: only `clients/_template` and `clients/demo` (CI enforces this).

## Client engagements (ADR 0015)

Clients never get Keystone source or branches of this repository. Each client gets a **client framework repository** generated from their needs and wants, with Keystone as a versioned library (`@keystone/runtime`), and every delivery is a versioned release candidate recorded here:

```sh
npm run ks -- delivery init --client acme --profile acme-profile.json          # once per client
npm run ks -- delivery release --client acme --version 1.0.0 --notes "…"       # per delivery: record + local tag delivery/acme/v1.0.0
npm run ks -- delivery build --client acme --version 1.0.0 --repo ../keystone-acme
```

| Where                                | What lives there                                                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Keystone repo `deliveries/<client>/` | profile, rule overrides, `delivery.json` (versions, packs, decision digests), `CHANGELOG.md`; tags `delivery/<client>/vX.Y.Z` |
| Client framework repo                | the client's workspace, tests and pipeline; `@keystone/runtime` in `package.json`                                             |

- Upgrades: raise the `@keystone/runtime` version in the client repo; record the delivery with `delivery release`. Client-written tests are never regenerated or overwritten.
- **Every Keystone release rolls out to every client (#633).** After `vX.Y.Z` is published, each client framework repository is rebuilt from that release and its `main` becomes the new product; the GitHub view and every local checkout then show the current product, never an older one.

### Client framework repository branching

| Branch / tag                | Purpose                                                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`                      | the client product as delivered by the latest Keystone release; changed only through pull requests                                                                        |
| `release/keystone-X.Y.Z`    | one rollout per Keystone release: runtime raised to `X.Y.Z`, framework rebuilt (`delivery build`), the client's checks green, then merged into `main` with a merge commit |
| tag `keystone-X.Y.Z`        | the delivered state of each rollout on `main`, to compare or restore                                                                                                      |
| tag `archive/<name>-<date>` | a retired state kept for reference; the branch itself is deleted                                                                                                          |
| `feat/*`, `fix/*`           | short-lived client work from `main`, squash-merged                                                                                                                        |

Rollout per release, per client:

```sh
git switch -c release/keystone-X.Y.Z origin/main          # in the client repository
npm install --save-dev "@keystone/runtime@npm:@asirigunarathna/keystone-runtime@^X.Y.Z"
npm run ks -- delivery build --client <client> --version <delivery> --repo ../<client-repo>   # in Keystone
npm run verify                                             # the client's own checks
# PR release/keystone-X.Y.Z → main (merge commit), tag keystone-X.Y.Z, delete the branch;
# every local checkout: git switch main && git pull --prune
```

- In the client repo, testers use `npx keystone <tool>` (gate, trends, flaky, failures, import, matrix, ui, record, sut, mcp).
- `clients/` in this repository holds Keystone's own demo and proving ground only; CI rejects any other client folder on IP branches.

## Repository settings (set once on GitHub)

Add a branch ruleset targeting `main`, `stage`, `dev`, `*-main`, `*-stage`, `*-dev`:

- require a pull request and the `test` check (the CI job name)
- block force-pushes and **deletion**

"Automatically delete head branches" may stay on for `feat/*` clean-up only once that ruleset exists: without it, merging a `dev → stage` or `stage → main` PR deletes `dev` or `stage`.

Rulesets need GitHub Pro (or a public repo); on the free plan with a private repo the rules above are a discipline, not enforced. Already applied in repo settings: rebase merging off, squash commits use the PR title with an empty body (no pre-filled trailers), automatic head-branch deletion off.

Promotion PRs go one step at a time (`dev → stage`, then `stage → main`); never open `dev → main`.
