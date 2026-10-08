# Execution: local first, cloud by choice

Where a run happens is chosen per run ([ADR 0010](adr/0010-local-first-execution.md)). Config, tags, run policy, results and reports are the same everywhere.

| Target      | Command                                                                 | Needs                              | Use for                                         |
| ----------- | ----------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------- |
| `local`     | `npm test`, `npm run test:changed`                                      | Node and Playwright browsers       | Writing and debugging; affected tests           |
| `container` | `npm run test:container` (with `npm run sut:up` for the proving ground) | OrbStack, Docker, Colima or Podman | Full suites, proving ground, perf smoke         |
| `cloud`     | push / PR / workflow dispatch                                           | GitHub Actions or the client's CI  | Shared gates (`stage`, release), scale, devices |

## Execution rule

Everything heavy or repeated runs locally on the container runtime (OrbStack by default on macOS); GitHub Actions runs only the shared gates — cheap PR checks, `stage` and release gates, nightly ([ADR 0010](adr/0010-local-first-execution.md)).

## What runs where by default

| Moment                                      | Target                | Suites                                      |
| ------------------------------------------- | --------------------- | ------------------------------------------- |
| Writing a test                              | `local`               | the test, then `@smoke` of its domain       |
| Before every push (pre-push hook)           | `local`               | format, lint, typecheck, affected tests     |
| Pull request into `dev`                     | `cloud` (cheap)       | format, lint, typecheck, affected tests     |
| Before promoting to `stage`                 | `container` (local)   | full regression with the proving ground     |
| Performance smoke, warm and cold cache runs | `container` (local)   | k6 and other perf smoke; `--fresh` for cold |
| `stage` (QA gate), nightly                  | `cloud` (shared gate) | full suites, all layers and lenses          |
| Release on `main`                           | `cloud`               | release smoke                               |

## Set up a container runtime

Keystone uses any Docker-compatible CLI (`CONTAINER_CLI`, default `docker`).

| Platform                              | Runtime                               | Setup                                                                                                                                                                             |
| ------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS (Apple Silicon), non-commercial | OrbStack (default)                    | `brew install --cask orbstack`, open it once, then `docker info`                                                                                                                  |
| macOS, commercial                     | OrbStack (licensed), Colima or Podman | `brew install colima docker docker-compose && colima start --cpu 3 --memory 4` or `brew install podman && podman machine init --cpus 3 --memory 4096` with `CONTAINER_CLI=podman` |
| Linux                                 | Docker Engine or Podman               | distribution packages                                                                                                                                                             |
| Windows                               | Podman or Docker on WSL2              | `podman machine init`                                                                                                                                                             |

On a 16 GB fanless laptop: two Playwright workers, one pod for the systems under test, one heavy run at a time; stop the runtime when idle; prune images weekly (`docker system prune -af --filter until=168h`).

## Client repositories

Every client export ships the same kit: `Containerfile`, `npm run test:container`, `npm run sut:up` with `compose/sut.example.yaml` to describe the client's own systems under test (copy to `compose/sut.yaml`, add `x-keystone-probes`), the pre-push gate and this guide. Verified on a fictional client: the exported suite runs in the runner container in 4 s warm.

## Budgets

GitHub's API quota is shared with the owner's tools and hosted minutes are finite: poll CI over REST at 30 s or slower, keep full suites off pull requests, and prefer `container` runs for anything heavy. Usage budgets per client are planned (#226).

## Measured on the owner's machine

M1 MacBook Air, 16 GB, OrbStack capped at 3 CPUs and 4 GiB: systems under test cold start 55 s (including image pulls), warm start 24 s; resident memory about 0.8 GiB; images 1.4 GB on disk. Petstore and PetClinic are amd64-only and run under Rosetta; Juice Shop is native arm64. Runner image 1.25 GB; `npm run test:container` cold (build + 56 tests) 113 s, warm 6 s.
