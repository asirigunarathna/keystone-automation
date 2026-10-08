# Test architecture

How Keystone and every client built on it (Acme included) design, organize and run tests. It names the target; the **Status** column says what exists today and which card delivers the rest.

## Principles

1. **Generate what can be derived; write only intent.** Specs (OpenAPI, UI scans) produce the mechanical layers. People write business rules and journeys.
2. **Write a case once; run it many ways.** One test case belongs to several suites through tags, and non-functional checks run as lenses over the same journeys.
3. **Change in one place.** Locators live in one ui object, business actions in one flow, data in one factory, settings in one config. Nothing is copied.
4. **Trace everything.** Requirement → test case → step → code → result → defect, in one results model.
5. **Reliable by construction.** User-facing locators, auto-waiting, isolation, controlled data and network. Flaky tests are detected and quarantined, never retried into green.
6. **Lean.** Run only what a change affects; keep evidence only for failures; give agents a summary, not reports.

## Portfolio: levels, types, methods and technologies

| Level                  | Types                                                                            | Method                                 | Technology (default · alternatives)                  | Module                                   | Status                              |
| ---------------------- | -------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------- | ---------------------------------------- | ----------------------------------- |
| Contract               | API contract (L2), consumer-driven contract                                      | Generated from OpenAPI; consumer pacts | Playwright request + zod/OpenAPI · Pact              | `api`, `api-layers`                      | api built; #22, #113                |
| API / service          | Stability (L0), coverage (L1), module rules (L3)                                 | Generated (L0–L1), scripted (L3)       | Playwright request                                   | `api-layers`                             | #22                                 |
| Integration / business | Business journeys (L4), data validation                                          | Scripted, data-driven                  | Playwright · DB clients                              | `api`, data                              | #118                                |
| UI system              | Feature, sanity, regression                                                      | Scripted from test cases               | Playwright TS · Cypress · Selenium via runner bridge | `web`                                    | web built; #72, #73                 |
| End to end             | Cross-channel journeys (UI + API + data)                                         | Scripted from test cases               | Playwright                                           | `web` + `api`                            | built (base)                        |
| Non-functional lenses  | Render (Web Vitals), responsive, accessibility, visual, localization, resilience | Lens over existing journeys            | Playwright · axe-core · snapshots                    | `render`, `responsive`, `a11y`, `visual` | #74, #26, #25, #28, #44, #114, #115 |
| Performance            | Load, stress, soak, spike; API timing budgets                                    | Profiles from L4 journeys              | k6 (to be confirmed, #52)                            | `perf`                                   | #24                                 |
| Security               | DAST baseline                                                                    | Scan of running app                    | OWASP ZAP                                            | `security`                               | #45                                 |
| Compatibility          | Cross-browser, cross-device                                                      | Same tests, device matrix              | Playwright projects · device clouds                  | `web` + adapter                          | #116                                |
| Mobile                 | Native, hybrid, mobile web                                                       | Scripted from test cases               | Appium · Playwright emulation                        | `mobile`                                 | #53, #27                            |
| Other stacks           | GraphQL, gRPC, messaging, desktop, AI features                                   | Per stack                              | Per stack                                            | new modules                              | #48                                 |

Out of Keystone's scope on purpose: unit and component tests owned by client developers. Keystone reads their results through the results model when a client wants one view.

## Suites from the same test cases

A test case is written once and tagged into every suite it belongs to ([#55](https://github.com/asirigunarathna/keystone-automation/issues/55)). Suites are selections, never copies.

| Suite        | Tag                     | Typical trigger (run policy, #80)                     |
| ------------ | ----------------------- | ----------------------------------------------------- |
| Smoke        | `@smoke`                | Every PR (affected only), every deploy                |
| Sanity       | `@sanity`               | After a fix or a small deploy, on the touched feature |
| Feature      | `@feature:<name>`       | Feature branch work and its PR                        |
| Regression   | `@regression`           | `stage` (QA gate), nightly                            |
| End to end   | `@e2e`                  | `stage` and release                                   |
| API layers   | `@layer:L0`…`@layer:L4` | L0–L2 on spec change, L3–L4 with regression           |
| Domain       | `@domain:<name>`        | Runs one business area                                |
| Traceability | `@req:<id>`, `@tc:<id>` | Reports and test management sync                      |

## Test case model and traceability

```ts
test(
  'Checkout with a saved card',
  {
    tag: ['@smoke', '@regression', '@feature:checkout', '@domain:orders', '@req:ORD-12', '@tc:TC-310'],
  },
  async ({ checkout }) => {
    await test.step('Given a customer with a saved card', () => checkout.signInAs('returning'));
    await test.step('When they pay with it', () => checkout.payWithSavedCard());
    await test.step('Then the order is confirmed', () => checkout.expectConfirmed()); // expected result
  },
);
```

Each step's expected result, actual result and evidence (trace position, screenshot, request and response) are recorded per step in the results model (#103), producing a traceability matrix per run (#104) and syncing with Jira Xray, TestRail or Azure Test Plans (#117). A failure arrives as an issue bundle (#29) with its requirement, case, step, code line, expected vs actual and a replay that steps forward and back (#106).

## Reference client structure (by business domain)

Every client workspace — Acme, the proving ground, a real engagement — has this shape (#105). New clients get it from `npm run new:client`.

```
clients/<name>/
├── client.config.ts          environments, module options, adapters, run policy, sustainability
├── keystone.json             selected modules and adapters (drives the export)
├── shared/
│   ├── fixtures/             roles and sessions, client-wide fixtures (test.extend)
│   └── ui/                   components shared across domains (header, tables, dialogs)
└── domains/
    └── <domain>/             one business area, e.g. orders, accounts, catalogue
        ├── ui/               ui objects: screens and components; the only place locators live
        ├── api/              service clients and schemas (zod) for this domain
        ├── flows/            business actions built from ui and api (signInAs, payWithSavedCard)
        ├── data/             factories for this domain's test data
        └── tests/            test cases: call flows, assert outcomes, carry tags and ids
```

Dependency rule inside a client, enforced by lint: `tests → flows → ui | api → @framework`. A test never touches a locator or a raw request; a ui object never asserts business outcomes. A changed screen means one ui object changes; a changed rule means one flow changes.

## Reliable UI automation (Playwright and TypeScript)

| Concern           | Practice                                                                                                                                    | Status                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Locators          | `getByRole` / `getByLabel` → `getByTestId` (agreed test-id contract) → text → CSS last; no XPath or `nth-child`; defined once per ui object | #108                        |
| Waiting           | Auto-wait and web-first assertions only; lint bans `waitForTimeout` and sleeps                                                              | #109                        |
| Isolation         | Fresh browser context per test; one stored session per role                                                                                 | #109, #42                   |
| Data              | Factories per domain; each test creates what it needs and cleans up                                                                         | #43                         |
| Network           | Mocks and HAR replay for third parties; fault injection for resilience                                                                      | #112                        |
| Change detection  | Scan screens, diff the accessibility tree and test ids, report affected ui objects and tests before running                                 | #110                        |
| Self-healing      | Fallback locators heal in-run as amber, never green, and open a fix PR for review                                                           | #111                        |
| Record and replay | Recorded journeys converted into ui objects, flows and a test case with ids                                                                 | #107                        |
| Evidence          | Trace on failure (step forward and back), screenshots, expected vs actual; video opt-in                                                     | built (lean defaults); #106 |
| Flakiness         | Pass-on-retry detected from history, auto-quarantined with a card, fixed or deleted within two weeks                                        | #109                        |

## API testing (contract-driven)

The client's OpenAPI spec generates L0 stability, L1 coverage and L2 contract tests at run time; nothing generated is committed. People write L3 rules and L4 journeys in `domains/<domain>/tests`, using the domain's `api/` clients and schemas. When the spec changes, the layers regenerate and an impact report lists the hand-written tests affected (#22, #75).

## Choosing the runner per engagement

Playwright with TypeScript is the default. A client on Cypress or Selenium keeps their runner through a runner bridge (#71–#73): config, run policy, results model, reporting, agents and sustainability stay identical; only the driver beneath ui objects changes. Migration happens case by case, with both suites reporting into one results model until the legacy suite is retired.

## What lives where

| Concern                                             | Keystone (IP)  | Client workspace                 |
| --------------------------------------------------- | -------------- | -------------------------------- |
| Config schema, lifecycle, results model, ports      | `src/core`     | —                                |
| Capabilities (web, api, lenses, generators)         | `src/modules`  | selected in `keystone.json`      |
| Integrations (CI, reports, agents, test management) | `src/adapters` | enabled in `client.config.ts`    |
| Screens, flows, data, test cases                    | —              | `clients/<name>/domains`         |
| Environments, secrets, run policy                   | schema only    | `client.config.ts`, `.env.<env>` |
