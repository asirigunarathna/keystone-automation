# Client: **CLIENT**

- Config: `client.config.ts` (environments keyed by `TEST_ENV`)
- Secrets: `.env.<env>` in this folder (git-ignored)
- Page objects: `pages/`, contracts: `schemas/`, tests: `tests/web`, `tests/api`
- Run: `CLIENT=__CLIENT__ TEST_ENV=dev npm test`
