# Estate audit, 2026-10-17 (#633)

The repository audit of the same day (`2026-10-17-repository-audit.md`) read Keystone's files only. This
audit covers the whole estate: both GitHub repositories (every branch, tag, pull request, release,
workflow, secret and variable name), both local checkouts (every branch against its remote) and the
local container engine (OrbStack: containers, images, volumes, networks, build cache).

## Findings and dispositions

| #   | Where                                   | Finding                                                                                                                                                     | Disposition                                                                                                                       |
| --- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | keystone-automation `ci` on `main`      | proving-ground job failed: the runner image has the Docker CLI and buildx but no Compose plugin (`unknown shorthand flag: 'f' in -f`)                       | Compose v5.6.0 pinned by version and checksum in `ci/runner.Containerfile`                                                        |
| 2   | keystone-automation `review` on `stage` | promotion PRs "Release X: a → b" failed the conventional-prefix rule and were merged anyway (no protection)                                                 | promotion PR titles `chore: release X.Y.Z (a → b)` in `docs/branching.md`; rulesets below                                         |
| 3   | both repositories                       | no branch protection, though `docs/branching.md` prescribes rulesets                                                                                        | rulesets to be applied on `main`, `stage`, `dev`                                                                                  |
| 4   | keystone-automation `cleanup`           | failing since 2026-10-11: `permissions` lacked `contents: read`, checkout of the private repository reported "Repository not found"                         | `contents: read` added                                                                                                            |
| 5   | keystone-acme                           | default branch `main` held the 2026-10-12 state on runtime 0.9.1; the current product lived only on draft PR #14                                            | per-release client rollout defined in `docs/branching.md`; acme rolled out on 0.9.3                                               |
| 6   | keystone-acme                           | Astronomy Shop compose `.env` had `DEMO_VERSION=latest`: 21 services ran unpinned images (SUS-004)                                                          | pinned to 3.1.0 in the rollout                                                                                                    |
| 7   | keystone-acme `keystone` workflow       | lint errors (Node globals, `require`) on the reset branch with runtime 0.9.1                                                                                | rerun on 0.9.3 in the rollout                                                                                                     |
| 8   | client `npm run verify`                 | runs live suites against the default environment's placeholder addresses (`dev.shop.example.com`) and fails with network errors when the systems are not up | Keystone root cause, carded                                                                                                       |
| 9   | keystone-automation                     | six stale remote branches (work merged through #584, #614)                                                                                                  | deleted with the owner's approval                                                                                                 |
| 10  | keystone-acme                           | three stale remote branches (work on the reset branch; PRs #12, #13 closed)                                                                                 | awaiting the owner's word                                                                                                         |
| 11  | local checkouts                         | keystone: 60 branches whose remote was gone, `main` 50 and `stage` 225 commits behind; acme: 6 gone branches                                                | deleted after checking each for unique work; long-lived branches fast-forwarded                                                   |
| 12  | `scripts/container.mjs`                 | a runner image and `node_modules` volume per lockfile hash, never pruned: 5 stale images, 5 volumes                                                         | stale ones pruned automatically after each build                                                                                  |
| 13  | OrbStack                                | 39.3 GB images (34.9 GB reclaimable), 976 MB unused volumes, 7.2 GB build cache                                                                             | swept with the owner's approval: unpinned, stale and unreferenced images, anonymous and stale volumes, cache; about 24.7 GB freed |
| 14  | keystone-automation releases            | GitHub Releases stop at 0.9.1; v0.9.2 and v0.9.3 are tags only                                                                                              | release notes to be published                                                                                                     |
| 15  | keystone-automation `market` workflow   | never run                                                                                                                                                   | review with the owner                                                                                                             |

## Method

Remote: `gh repo list`, then per repository the branches API (last commit, ahead/behind `main`,
protection), tags, open PRs and issues, releases, every workflow's last run and its failed log,
secret and variable names. Local: `git for-each-ref` with upstream tracking per checkout, stash and
status; each branch to delete checked with `git cherry` and file presence on the integration branch.
Containers: `docker system df`, every container, image, volume and network; each image matched to
the files that reference it before any removal.
