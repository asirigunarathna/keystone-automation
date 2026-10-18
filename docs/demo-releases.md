# Client demo releases

`keystone-ai-dlc-demo` is the one client demo (owner, 2026-10-18). Every Keystone release is shown there installed **from zero**: nothing carries over from the previous release except the client's recorded profile. The previous release is never lost; it is tagged and archived first. keystone-acme, the demo before it, is archived on GitHub (read-only), with every branch kept as an `archive/acme-final/<branch>` tag.

## Branching

| Ref                             | What it is                                                                                                                               | Lifetime                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `main`                          | The demo of the current Keystone release                                                                                                 | Changed by pull request only                                             |
| `install/v<x.y.z>`              | The fresh install of a release: the whole tree replaced                                                                                  | Merged into `main` with a merge commit, then deleted at the next refresh |
| `feat/<card>-<slug>`            | Work during the release: tests built through the AI-DLC, fixes, evidence                                                                 | Squash-merged into `main`                                                |
| tag `v<x.y.z>`                  | The install merged: the start of the release's demo                                                                                      | Permanent                                                                |
| tag `archive/v<x.y.z>/<branch>` | Each branch's final state when the next release replaces it (`main` as `archive/v<x.y.z>/main`); every branch but `main` is then deleted | Permanent                                                                |

There is no `dev` or `stage`: the demo is one environment, and each release is one line of history from `v<x.y.z>` to `archive/v<x.y.z>/main`; all archive tags sit at one level because a git ref cannot be both a name and a folder. A GitHub release per `v<x.y.z>` carries the delivery notes. Defects found by a release stay open across refreshes; the next release's suite links to them when it hits them again.

## The refresh, per release

1. **Record the delivery** in the Keystone repo: `npm run ks -- delivery release --client ai-dlc-demo --version <x.y.z> --notes "…"`. The demo's delivery version is the Keystone version it shows.
2. **Refresh:** `npm run ks -- delivery refresh --client ai-dlc-demo --version <x.y.z> --remote asirigunarathna/keystone-ai-dlc-demo`. It:
   - tags every branch as `archive/v<previous>/<branch>` (`main` included) and verifies each tag against the remote before anything is removed; a mismatch stops it with nothing removed;
   - closes open pull requests with a comment naming their tag, and deletes every branch but `main`;
   - purges the repository's Actions caches, and sets `KEYSTONE_RUNNER` (local by default) before the install pull request exists, so its first CI run lands on this Mac's runners;
   - checks out Keystone at tag `v<keystone>` into a temporary worktree, installs it with an empty npm cache, and runs **that release's** generator on the recorded profile into a fresh clone, on `install/v<x.y.z>`, with the release's runtime and lockfile;
   - opens the install pull request to `main`.
3. **Review and merge** the install pull request; its CI is the first run of the release.
4. **Finish:** the same command with `--finish --checkout ../keystone-ai-dlc-demo` tags `v<x.y.z>`, publishes the GitHub release and replaces the local checkout with a fresh clone (the old one is kept beside it, renamed, for the owner to delete).
5. The control room's client dashboard reads the fresh checkout; the agents build the release's tests through the AI-DLC on `feat/*` branches.

Locally, "zero cache" covers the npm cache of the install, the Actions caches and the checkout. Pinned container images are kept: their digests are the same bits, and downloading them again proves nothing.
