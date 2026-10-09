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
- Promotions (`dev → stage`, `stage → main`) use a merge commit so the branches stay aligned; features are squash-merged.
- Every promotion carries the release gate verdict (`npm run gate`, #276): NO-GO blocks it; CONDITIONAL needs the release owner to accept each listed risk in the release ticket.
- `main` is tagged on every merge (`vX.Y.Z`, SemVer of the package; `CORE_API_VERSION` moves independently and only for core changes).
- IP branches never contain real client folders: only `clients/_template` and `clients/demo` (CI enforces this).

## Client engagements

```mermaid
gitGraph
  commit id: "v0.3.0" tag: "v0.3.0"
  branch acme-main
  branch acme-stage
  branch acme-dev
  checkout acme-dev
  commit id: "select modules, config"
  commit id: "pages, tests"
  checkout acme-stage
  merge acme-dev
  checkout acme-main
  merge acme-stage id: "export → acme repo"
```

| Branch            | Created from             | Purpose                                        |
| ----------------- | ------------------------ | ---------------------------------------------- |
| `<client>-main`   | an IP `main` release tag | what has been delivered to the client          |
| `<client>-stage`  | `<client>-main`          | client release candidate                       |
| `<client>-dev`    | `<client>-main`          | client integration; feature branches land here |
| `<client>/feat-*` | `<client>-dev`           | one change each                                |

Start an engagement:

```bash
git switch main && git pull
git switch -c acme-main && git push -u origin acme-main
git switch -c acme-stage && git push -u origin acme-stage
git switch -c acme-dev && git push -u origin acme-dev
npm run new:client -- acme        # edit clients/acme/keystone.json to select modules
```

Flow: `<client>/feat-*` → `<client>-dev` → `<client>-stage` → `<client>-main`.

Upgrading a client to a new IP release: merge the IP `main` tag into `<client>-dev`, then promote as usual.

Improvements found during client work that belong in the IP are re-done on a `feat/*` branch from IP `dev`. Client branches are **never** merged into IP `dev`, `stage` or `main`.

## Delivering into the client's repository

The client's own repository (in their organisation) receives an **export**, not a git merge. A merge would carry the full IP history, every module and every other commit; the export carries only core, the modules and adapters selected in `clients/<client>/keystone.json`, and that client's folder.

```bash
git switch acme-main
npm run client:export -- acme ../acme-test-automation              # first delivery
npm run client:export -- acme ../acme-test-automation --framework-only   # later IP upgrades
```

Then, in the client repository: `npm ci && npm run verify`, commit, and push under your own identity. `keystone.lock.json` records the Keystone version, core API version, source commit and selected modules for traceability.

The client repository uses the same `dev → stage → main` flow. Their team and their AI agents build test suites in `clients/<client>`; `src/` and `tests/core` are framework-owned and only change through `--framework-only` refreshes.

## Repository settings (set once on GitHub)

Add a branch ruleset targeting `main`, `stage`, `dev`, `*-main`, `*-stage`, `*-dev`:

- require a pull request and the `test` check (the CI job name)
- block force-pushes and **deletion**

"Automatically delete head branches" may stay on for `feat/*` clean-up only once that ruleset exists: without it, merging a `dev → stage` or `stage → main` PR deletes `dev` or `stage`.

Rulesets need GitHub Pro (or a public repo); on the free plan with a private repo the rules above are a discipline, not enforced. Already applied in repo settings: rebase merging off, squash commits use the PR title with an empty body (no pre-filled trailers), automatic head-branch deletion off.

Promotion PRs go one step at a time (`dev → stage`, then `stage → main`); never open `dev → main`.
