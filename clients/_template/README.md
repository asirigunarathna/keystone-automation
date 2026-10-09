# Client: **CLIENT**

Organised by business domain (docs/test-architecture.md, rule AUT-001):

```
client.config.ts   environments, module options, adapters, run policy, sustainability
keystone.json      selected modules and adapters (drives the export)
shared/            client-wide fixtures (roles, sessions) and ui components used across domains
domains/<domain>/
  ui/              ui objects — the only place locators live
  api/             service clients and schemas (zod) for this domain
  flows/           business actions built from ui and api
  data/            test-data factories
  tests/web|api/   test cases: call flows (UI) or the api client (API), assert outcomes, carry tags
```

Dependency rule (lint-enforced): `tests → flows → ui | api → @framework`. UI tests never import ui objects.

- Secrets: `.env.<env>` in this folder (git-ignored)
- Run: `npm run ks -- run --client __CLIENT__ --env dev --trigger pr`
