---
target: contract-design
plugin: keystone-qe
adds:
  produces: []
fragments:
  - anchor: after-step:4
    order: 500
---

## fragment: after-step:4

### Keystone QA/QE: Contracts that generate their own tests

Publish each API contract as OpenAPI (or Swagger 2.0). Keystone generates API layers L0–L2 from it
(stability, documented status, schema) for Playwright and for the team's API tool
(`npx keystone api-collection`), so contract drift fails a build instead of a release.
