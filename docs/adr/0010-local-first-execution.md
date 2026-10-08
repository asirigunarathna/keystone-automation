# 0010 — Local-first execution with Podman, cloud optional

- Status: accepted
- Date: 2026-10-08

## Context

Every test run so far happened on GitHub-hosted runners, and the board automation runs under the owner's token. On 2026-10-08 the owner's GraphQL quota (5,000 points an hour) ran out, blocking the board and the owner's own tools. Hosted minutes, API quotas and cloud fees are finite for Keystone and for every client; testing must not stop when one runs out, and a full suite should not need the cloud at all.

## Decision

A run's **target** is a choice made per run, never a property of the tests:

| Target      | Where it runs                                                                                | Use for                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `local`     | Playwright on the host                                                                       | Writing and debugging tests; affected tests before a push                                     |
| `container` | The pinned Playwright image in **Podman**, with the systems under test from one compose file | Full suites, proving ground, performance smoke; the default for anything beyond a quick check |
| `cloud`     | GitHub Actions (hosted or self-hosted runner), another CI, device and browser clouds         | Shared gates (`stage`, release), scale, real devices, client CI                               |

- The container runtime is a setting, not a dependency: Keystone calls a Docker-compatible CLI (`CONTAINER_CLI`, default `docker`) with standard OCI images and compose files.
  - **macOS (owner's machine, non-commercial phase): OrbStack.** Lightest on Apple Silicon (dynamic memory, fast file sharing, near-zero idle cost), Docker-compatible, so Testcontainers and compose work unchanged. Free for personal and non-commercial use; **a commercial phase needs an OrbStack licence or a switch to Podman or Colima**, which changes no Keystone file.
  - **Linux and Windows, CI, clients:** Docker Engine, Podman (`CONTAINER_CLI=podman`) or Colima; GitHub's Ubuntu runners provide Docker and Podman.
  - On macOS every runtime runs a Linux VM; keeping that VM small, not the tool, is what saves resources.
- **Laptop default:** tests run natively on the host (no VM in the browser path); the systems under test run as **one pod**. The `container` target (tests inside the runner image) is for CI parity: before `stage`, or to reproduce a CI-only failure.
- **Cache modes:** _warm_ (default) reuses image layers, npm cache and a running pod for fast repeated runs; _cold_ (`--fresh`) rebuilds with no cache and new containers and volumes, scheduled nightly and before releases so results never depend on a cache.
- One **compose file** defines the systems under test for local and CI; one slim **runner image** (Chromium headless shell only, 1.25 GB measured; the full image only for cross-browser runs), pinned to the Playwright version in the lockfile, runs tests in containers and in CI.
- Config, tags and run policy (#80), results model, reports and agent summaries are identical across targets; only where the process runs changes.
- A **pre-push gate** runs the cheap checks and affected tests locally, so pull-request CI stays small; full suites run on `stage`, nightly and on demand.
- Cloud is opt-in per run and per client, with usage budgets.

## Execution rule (binding)

Runs kept off the cloud **must run on the local container runtime (OrbStack on the owner's Mac)**, not in GitHub Actions:

- the pre-push gate: format, lint, typecheck, affected tests;
- full regression and the proving ground (Petstore, PetClinic, Juice Shop) before promoting to `stage`;
- container and CI-parity runs with the pinned runner image;
- performance smoke runs (k6 and others);
- repeated warm and cold cache runs.

**GitHub Actions is used only for the shared gates:** cheap pull-request checks, the `stage` and release gates, and nightly. Scripts (`sut:up`, `sut:down`, `test:container`, the run CLI) use the local runtime first.

## Consequences

- Testing continues when cloud quotas run out; cloud spend is reserved for shared gates and scale.
- Developers need a container runtime for full suites (setup guide); quick checks still run natively.
- Client exports ship the compose file, runner image and run CLI, so client teams get the same local-first workflow.
- A self-hosted runner in Podman lets GitHub orchestrate runs on the owner's machine when hosted minutes are short.
