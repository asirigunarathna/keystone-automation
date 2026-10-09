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

- **Safe by default:** write operations (POST, PUT, PATCH, DELETE) are skipped unless `allowWrites: true` — never for production.
- **Deterministic data:** request values come from examples, defaults, enums, then typed placeholders; fields that are usually unique (name, email, code…) get a per-run suffix.
- **Spec cache:** the spec is fetched at collection time into `.cache/openapi/` and reused for `maxSpecAgeMinutes` (default 10); its hash drives stability modes.
- **Stability modes** (`stabilityMode`): `auto` (default) runs _discovery_ when the spec changed or nothing is known yet, otherwise _guard_; `sweep` fails on every 5xx.
- **Results:** the run summary shows passed/failed/skipped per layer and lists amber findings.
