# 0008 — Systems under test for the proving ground

- Status: accepted
- Date: 2026-10-08
- Evidence: spike run [#37796893639](https://github.com/asirigunarathna/keystone-automation/actions/runs/37796893639) (card #81, tech task #139)

## Context

Keystone must be proven on systems shaped like a client's before each release (#82): a UI, an OpenAPI spec, authentication, business data with relationships, and a state that resets between runs. It has to start in CI cheaply and deterministically; shared public sandboxes are rejected because their data changes under the tests.

## Options and evidence (GitHub-hosted runner, `ubuntu-latest`)

| Candidate             | Image                                   | Ready (pull + boot) | What it offers                                                                                            | Reset                               | Memory  |
| --------------------- | --------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------- |
| Swagger Petstore v3   | `swaggerapi/petstore3`                  | 10 s                | OpenAPI 3.0.4, 13 paths, 19 operations, `api_key` and OAuth schemes                                       | fresh container                     | 209 MiB |
| Spring PetClinic REST | `springcommunity/spring-petclinic-rest` | 23 s                | OpenAPI 3.1, 19 paths, 43 operations, 9 tags (owners, pets, visits, vets, specialties…), 10 seeded owners | restart returns seeded data in 13 s | 323 MiB |
| OWASP Juice Shop      | `bkimminich/juice-shop`                 | 15 s                | Angular UI, login and product APIs (46 products), partial OpenAPI (B2B)                                   | fresh container                     | 163 MiB |
| RealWorld Conduit     | —                                       | —                   | No maintained official image; building from source per run costs minutes                                  | —                                   | —       |

## Decision

Three systems, each proving a different part of Keystone:

| System             | Proves                                                                                                                                     | Cards                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| **Petstore v3**    | OpenAPI-driven L0–L2 generation, auth schemes, contract drift and impact                                                                   | #22, #75                  |
| **PetClinic REST** | Business-domain API testing (L3/L4) and the domain-based client structure (owners, pets, visits, vets as domains), data creation and reset | #82, #105, #43            |
| **Juice Shop**     | UI journeys, locator strategy, anti-flakiness, authentication by role, accessibility and security lenses                                   | #108, #109, #42, #28, #45 |

Conduit is dropped for lack of a reliable image. PetClinic's Angular UI has no published image; its REST API is used alone.

## Rules

- Images are **pinned** by version (and digest) in the proving-ground job (#82), never `latest`: `spring-petclinic-rest:4.0.2`, `juice-shop:v20.2.0`, `petstore3` at a digest.
- Each CI job starts fresh containers; a mid-run reset restarts the container. Tests still create their own data (#43) and never depend on seeded rows beyond reading them.
- Together the three use about 0.7 GiB of memory and are ready in about 25 s when started in parallel, so they run as service containers on `stage` (QA gate) and nightly; `dev` runs them only when proving-ground tests change (run policy, #80).
- Local runs need a container runtime (Docker, Colima or Podman); Testcontainers (#204) is the local alternative.

## Consequences

- Every release is proven on API generation, business-domain API and UI journeys before it reaches `main`.
- Image upgrades are deliberate: a version bump is its own PR, proven by a proving-ground run, so the system under test never changes underneath a release.
- If a client's stack differs sharply (mobile, gRPC, messaging), a further system is added by ADR rather than stretching these three.
