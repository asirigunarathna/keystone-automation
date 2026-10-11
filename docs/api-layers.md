# API layers from OpenAPI

Rules LAY-002 and LAY-003: when a system has an OpenAPI spec, L0–L2 are generated from it at run time and never hand-written. People write L3 (module rules) and L4 (business journeys).

## Use

1. Name the spec per environment in `client.config.ts`:

   ```ts
   environments: {
     qa: { modules: { 'api-layers': { specs: { orders: { url: 'https://qa.api.example.com/openapi.json' } } } } },
   },
   ```

2. Add one spec file in the domain, e.g. `domains/orders/tests/api/layers.spec.ts`:

   ```ts
   import { defineApiLayers, test } from '@framework';

   defineApiLayers(test, { name: 'orders', domain: 'orders' });
   ```

## Layers

| Layer        | Checks                                  | Fails (red)                                                               | Reported, not failing (amber)          |
| ------------ | --------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------- |
| L0 stability | Every safe operation responds           | 5xx, network errors (guard mode: only new ones)                           | discovery mode records unstable routes |
| L1 coverage  | Every documented operation is reachable | 404 not documented for the operation, 405                                 | —                                      |
| L2 contract  | Status and body match the spec          | 5xx, undocumented status, schema drift, body not JSON while declared JSON | missing response schema or contract    |

## Behaviour

- **OpenAPI 3 or Swagger 2.0:** Swagger 2.0 specs are converted to OpenAPI 3 when cached (#465), so both drive the same layers and typed clients.

- **Safe by default:** write operations (POST, PUT, PATCH, DELETE) are skipped unless `allowWrites: true` — never for production.
- **Deterministic data:** request values come from examples, defaults, enums, then typed placeholders; fields that are usually unique (name, email, code…) get a per-run suffix.
- **Spec cache:** the spec is fetched at collection time into `.cache/openapi/` and reused for `maxSpecAgeMinutes` (default 10); its hash drives stability modes.
- **Stability modes** (`stabilityMode`): `auto` (default) runs _discovery_ when the spec changed or nothing is known yet, otherwise _guard_; `sweep` fails on every 5xx.
- **Results:** the run summary shows passed/failed/skipped per layer and lists amber findings.

## What each environment is known for (#257)

Facts about one environment live in data files beside the tests, not in test code: `environments/<env>/` in a client repository (`clients/<client>/environments/<env>/` in the Keystone repo). Each entry names an operation (operationId or `METHOD /path/{template}`) and its reason.

| File                   | Holds                                                            | Effect on the layers                                                                       |
| ---------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `slow-routes.json`     | `{ routes: [{ operation, maxMs, reason }] }`                     | the request waits up to `maxMs`; the case is annotated as a known slow route               |
| `spec-deviations.json` | `{ deviations: [{ operation, code, status?, reason, issue? }] }` | a matching red L2 finding is reported amber with the reason, until spec or system is fixed |
| `seed-data.json`       | `{ values: { <parameter>: <value> }, reason? }`                  | parameters take the environment's known values (write cases keep their own ids)            |

Files are validated when the layers load; an invalid file stops collection with its name. The proving ground records Petstore's two text-as-JSON answers this way.

## When the contract changes

- Declare which operations a hand-written L3/L4 case exercises with `@op:<operationId>` tags.
- `npm run api:preflight -- --spec <file|url> --client <name>` fails fast when a tagged operation was renamed or removed (#268).
- `npm run api:impact -- --old <spec> --new <spec> --client <name>` lists operations added, removed or changed, marks breaking ones, and names the tests affected (`reports/api-impact.md`); `--fail-on-breaking` makes it a gate.

## Generated clients for L3 and L4

`npm run api:client -- --spec <file|url> --client <name> --domain <domain> [--tag <tag>] [--strip-prefix /api]` writes:

- `domains/<domain>/api/<domain>.generated.ts` — zod schemas for the spec's components and one typed function per operation (`ownersApi(api).getOwner(id)`), validating 2xx bodies; regenerate it, never edit it (AUT-006).
- `domains/<domain>/tests/api/<operationId>.scaffold.ts` — an L3 starter with its `@op` tag, created once and not run until renamed to `.spec.ts` with a real assertion.

Hand-written L3/L4 tests then hold only business rules; contracts come from the spec. Override `expectStatus` (and `schema: undefined`) only to document a known spec mismatch, with a comment.

## Stateful workflows (L4, generated)

`defineApiWorkflows(test, { name, domain, include })` derives create chains from the spec (#281): a `{param}` in a create path means "create the parent first", so `POST /owners` → `POST /owners/{ownerId}/pets` → `POST /owners/{ownerId}/pets/{petId}/visits` becomes one case. Each chain creates every resource with valid, run-unique data (sample values respect each field's `pattern`; reference objects such as a pet type come from their list endpoint), checks every response against its contract, reads each resource back, then deletes in reverse order. Workflows create data, so they run only when the spec allows writes (`specs.<name>.allowWrites`, or the module-wide `allowWrites`); never against production. They complement, not replace, hand-written business journeys.
