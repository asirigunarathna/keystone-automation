# automation-core

A reusable test automation foundation: a **stable core**, **pluggable capability modules**, and **isolated client workspaces**. Built on Playwright + TypeScript. Current capabilities: **Web UI** and **API**. Designed to grow into non-functional testing (performance, accessibility, security, visual) without changing the base.

## Quick start

```bash
npm ci
npx playwright install chromium
npm test                 # framework self-tests + demo client (web + api)
npm run test:smoke       # @smoke only
npm run report           # open HTML report
```

## Run against a client / environment

```bash
CLIENT=demo TEST_ENV=staging npm test
BROWSERS=chromium,firefox,webkit npm run test:web
WEB_BASE_URL=https://qa.example.com npm run test:web   # one-off override
```

## Onboard a new client

```bash
npm run new:client -- acme
# edit clients/acme/client.config.ts, add pages/, schemas/, tests/
CLIENT=acme npm test
```

## Layout

```
src/
  core/            Stable contract: config, module registry & lifecycle, logging, errors
  modules/
    web/           BasePage, BaseComponent, openPage fixture
    api/           ApiClient, auth strategies, schema contracts, timings
  index.ts         Public API ("@framework") — the only thing clients import
clients/
  _template/       Scaffold for new clients
  demo/            Reference client (TodoMVC + JSONPlaceholder)
tests/core/        Tests of the framework itself
docs/              Architecture, ADRs, extension guide
```

## Commands

| Command                | Purpose                         |
| ---------------------- | ------------------------------- |
| `npm run verify`       | lint + typecheck + all tests    |
| `npm run test:core`    | framework self-tests only       |
| `npm run test:web/api` | one capability                  |
| `npm run new:client`   | scaffold a client from template |

Reports: `reports/html`, `reports/junit.xml`, traces/videos on failure in `reports/artifacts`.

See [docs/architecture.md](docs/architecture.md) and [docs/extending.md](docs/extending.md).
