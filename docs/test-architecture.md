# Test architecture

How Keystone and every client built on it (Acme included) design, organize and run tests. It names the target; the **Status** column says what exists today and which card delivers the rest.

## Principles

The principles below are the summary; the binding, machine-readable version is the [QA/QE rule base](rules.md) (`rules/*.json`), which the framework generator applies per client.

1. **Generate what can be derived; write only intent.** Specs (OpenAPI, UI scans) produce the mechanical layers. People write business rules and journeys.
2. **Write a case once; run it many ways.** One test case belongs to several suites through tags, and non-functional checks run as lenses over the same journeys.
3. **Change in one place.** Locators live in one ui object, business actions in one flow, data in one factory, settings in one config. Nothing is copied.
4. **Trace everything.** Requirement → test case → step → code → result → defect, in one results model.
5. **Reliable by construction.** User-facing locators, auto-waiting, isolation, controlled data and network. Flaky tests are detected and quarantined, never retried into green.
6. **Deterministic by default.** Scripts scaffold and generate, rules select and decide, people approve; AI is a supervised plug-in only when a client asks for it ([ADR 0011](adr/0011-deterministic-by-default.md)).
7. **Lean.** Run only what a change affects; keep evidence only for failures; give agents a summary, not reports.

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

## Technology catalogue

Each test type has a **default** (what Keystone builds and supports first) and vetted **alternatives**, chosen per client by the criteria below and recorded in the engagement assessment (#76). Whatever the tool, results land in the one results model: natively (Playwright), through a runner bridge (Cypress, Selenium: #71–#73), or through a results import adapter (JUnit, Allure, TRX, k6, Lighthouse, ZAP, Newman).

### Functional

| Test type                                 | Default                                                      | Alternatives                                                                           | Choose an alternative when                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Web UI (system, feature, regression, e2e) | Playwright + TypeScript                                      | Cypress; Selenium 4 / WebdriverIO                                                      | The client already runs it at scale, or needs a language Playwright's team does not use (Selenium covers Java, C#, Python) |
| Gherkin / BDD layer (optional)            | — (plain test cases with steps)                              | playwright-bdd, Cucumber; Reqnroll (.NET)                                              | Business owns acceptance criteria in Gherkin or a regulator expects it                                                     |
| Component (developer-owned)               | Out of scope; results imported                               | Playwright CT, Cypress CT, Testing Library                                             | Client wants one view of unit, component and system results                                                                |
| API functional (L3, L4)                   | Playwright request + zod                                     | Cypress `cy.request`; Postman / Newman; REST Assured (Java); Karate (JVM)              | Existing Postman collections or JVM teams to keep                                                                          |
| API contract (L2)                         | Generated from OpenAPI (zod / Ajv)                           | Pact (consumer-driven); Schemathesis (property-based fuzzing); Spectral (spec linting) | No OpenAPI spec (Pact), or the spec needs fuzzing and quality gates                                                        |
| GraphQL                                   | Playwright request + schema introspection                    | graphql-codegen typed clients; Apollo tooling                                          | Typed client generation is needed                                                                                          |
| gRPC                                      | `@grpc/grpc-js`                                              | grpcurl; ghz for load                                                                  | Polyglot teams or protocol-level load                                                                                      |
| Messaging and events                      | Client libraries behind one port (kafkajs, amqplib, AWS SDK) | AsyncAPI-driven generation; Testcontainers brokers                                     | Event contracts exist (AsyncAPI) or brokers must be ephemeral                                                              |
| Mobile native and hybrid                  | Appium 2 (WebdriverIO)                                       | Maestro; Detox (React Native); Espresso / XCUITest (developer-owned)                   | Speed of authoring (Maestro) or React Native depth (Detox)                                                                 |
| Mobile web                                | Playwright device emulation                                  | Real devices through a device cloud                                                    | Real-device behaviour matters (payments, camera, sensors)                                                                  |
| Desktop                                   | Playwright for Electron                                      | Appium Windows / WinAppDriver; FlaUI                                                   | Native Windows applications                                                                                                |
| Data and databases                        | SQL / NoSQL clients behind a port                            | Great Expectations; dbt tests; Testcontainers                                          | Data pipelines rather than application data                                                                                |

### Non-functional

| Test type                              | Default                                                   | Alternatives                                                                                                     | Choose an alternative when                                                                        |
| -------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Page rendering (lab)                   | Lighthouse CI on key pages                                | WebPageTest; sitespeed.io                                                                                        | Deep waterfall analysis or many locations                                                         |
| Page rendering (in journey)            | Playwright + `web-vitals` (LCP, CLS, INP, TTFB) as a lens | —                                                                                                                | —                                                                                                 |
| Page rendering (field)                 | Chrome UX Report (CrUX) where available                   | The client's RUM (Datadog, New Relic, Dynatrace)                                                                 | The client has RUM; field data beats lab data for priorities                                      |
| Load, stress, soak, spike              | k6 (JavaScript, CI-friendly, cloud or self-hosted)        | JMeter (protocol breadth, enterprise standard); Gatling (very high load, JVM); Locust (Python); Artillery (Node) | The client standardised on JMeter or Gatling, needs protocols k6 lacks, or the team writes Python |
| Browser-level load                     | k6 browser                                                | Playwright with a small fleet                                                                                    | Front-end performance under load matters more than throughput                                     |
| Performance observability              | Metrics from the tool into the results model              | Grafana / Prometheus, Datadog, New Relic, Dynatrace correlation                                                  | Bottlenecks must be traced to services (APM)                                                      |
| Accessibility                          | axe-core (`@axe-core/playwright`) as a lens               | Pa11y; Lighthouse accessibility; manual screen-reader passes (NVDA, VoiceOver)                                   | WCAG audits need manual verification beyond automated rules                                       |
| Visual regression                      | Playwright screenshots with reviewed baselines            | Applitools Eyes; Percy; Chromatic (Storybook); BackstopJS                                                        | AI-assisted diffing at scale, or a component library in Storybook                                 |
| Responsive                             | Playwright viewport matrix as a lens                      | Device clouds                                                                                                    | Real-device rendering differences                                                                 |
| Cross-browser and device compatibility | Playwright projects (Chromium, Firefox, WebKit)           | BrowserStack; Sauce Labs; LambdaTest; AWS Device Farm                                                            | Real browsers, versions or devices are contractual                                                |
| Security (dynamic)                     | OWASP ZAP baseline                                        | Nuclei; Burp Suite (manual)                                                                                      | Template-based checks or manual penetration support                                               |
| Security (supply chain, static)        | npm audit, Dependabot, gitleaks                           | Snyk; CodeQL; Semgrep                                                                                            | Client already licenses them; developer-owned SAST                                                |
| Localization                           | Playwright locale matrix + pseudo-localization as a lens  | i18n linting in the client's build                                                                               | Translation keys are managed in code                                                              |
| Resilience                             | Playwright route faults (latency, errors, offline)        | Toxiproxy; Chaos Mesh; Gremlin                                                                                   | Faults must be injected below the browser (network, services, infrastructure)                     |
| AI and LLM features                    | Golden sets with rubric scoring                           | promptfoo; DeepEval; Ragas                                                                                       | Retrieval quality (Ragas) or large evaluation suites                                              |

### Supporting

| Need                             | Default                                               | Alternatives                                                                |
| -------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| Mocks and service virtualization | Playwright routes and HAR replay                      | Prism (mock server from OpenAPI); WireMock; Mockoon; MSW                    |
| Ephemeral dependencies           | Docker service containers in CI                       | Testcontainers                                                              |
| Test data                        | Typed factories with Faker                            | Synthetic data generators; masked production subsets (with client approval) |
| Reporting                        | `summary.md` / `summary.json`, Playwright HTML, JUnit | Allure; ReportPortal; Grafana dashboards                                    |
| Test management                  | Traceability tags in code                             | Jira Xray; TestRail; Azure Test Plans; Zephyr                               |
| CI                               | GitHub Actions                                        | Azure DevOps; GitLab CI; Jenkins; Bitbucket Pipelines; CircleCI             |

### Selection criteria (recorded per engagement)

1. **What the client already runs** — augment or migrate before replacing (strangler, not rewrite).
2. **Team language and skills** — the people who will own the suite after handover.
3. **Coverage needed** — protocols, browsers, devices, scale.
4. **Run cost** — CI minutes, cloud fees, licence fees; lean defaults first.
5. **Licensing and data rules** — open source vs commercial, data residency for cloud tools.
6. **Integration** — the client's CI, reporting, test management and AI agents.

A choice outside the default needs a short decision record in the client's assessment; a new default for Keystone needs an ADR.

## Suites from the same test cases

A test case is written once and tagged into every suite it belongs to ([#55](https://github.com/asirigunarathna/keystone-automation/issues/55)). Suites are selections, never copies.

| Suite        | Tag                                         | Typical trigger (run policy, #80)                     |
| ------------ | ------------------------------------------- | ----------------------------------------------------- |
| Smoke        | `@smoke`                                    | Every PR (affected only), every deploy                |
| Sanity       | `@sanity`                                   | After a fix or a small deploy, on the touched feature |
| Feature      | `@feature:<name>`                           | Feature branch work and its PR                        |
| Regression   | `@regression`                               | `stage` (QA gate), nightly                            |
| End to end   | `@e2e`                                      | `stage` and release                                   |
| API layers   | `@layer:L0`…`@layer:L4`                     | L0–L2 on spec change, L3–L4 with regression           |
| Domain       | `@domain:<name>`                            | Runs one business area                                |
| Traceability | `@req:<id>`, `@ac:<req>/<AC-n>`, `@tc:<id>` | Reports, test management sync, requirement ledger     |

## Test case model and traceability

```ts
import { step, test } from '@framework';

test(
  'Checkout with a saved card',
  {
    tag: ['@smoke', '@regression', '@feature:checkout', '@domain:orders', '@req:ORD-12', '@tc:TC-310'],
  },
  async ({ checkout }) => {
    await step('Given a customer with a saved card', 'the customer is signed in', () =>
      checkout.signInAs('returning'),
    );
    await step('When they pay with it', 'payment is accepted', () => checkout.payWithSavedCard());
    await step('Then the order is confirmed', 'order status is Confirmed', () => checkout.expectConfirmed());
  },
);
```

Each step records its expected and actual result in the results model (`step(title, expected, body)`). Every run writes a requirement-level traceability matrix (`reports/traceability.md`) and lists failing requirements in `summary.md`; a failure names its failing step with expected vs actual and a ready replay command (`npx playwright show-trace …`). Results sync with Jira Xray, TestRail or Azure Test Plans (#117), and failures arrive as issue bundles (#29).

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
        └── tests/web|api/    test cases: UI tests call flows; API tests use the api client with
                              the domain's schemas; all assert outcomes and carry tags and ids
```

Dependency rule inside a client, enforced by lint: `tests → flows → ui | api → @framework`. A UI test never imports a ui object or touches a locator; a ui object never imports flows or tests and never asserts business outcomes. API tests exercise the API itself, so they use the `api` client directly with the domain's schemas. A changed screen means one ui object changes; a changed rule means one flow changes.

## A client's product portfolio (#472)

One client, one delivered framework, every product it owns. The first web and api systems are the defaults (`web`, `api`); every further product is a named system with its domains:

```ts
defaults: { systems: { 'code-web': { kind: 'web', domains: ['code-accounts', 'code-repositories'] }, 'code-api': { kind: 'api', domains: ['code-repositories'] } } },
environments: { local: { systems: { 'code-web': { baseUrl: 'http://localhost:3300/' }, 'code-api': { baseUrl: 'http://localhost:3300/api/v1/' } } } },
```

- Each further system gets its own projects (`web-chromium-code-web`, `api-code-api`) running only its domains against its address; the default projects leave those domains alone. Single-product clients see no change.
- A domain belongs to one web and one api system; the generator refuses a domain that lists two of a kind and maps the profile's further systems, environments and CI projects.
- Sign-in sessions use the project's address; API layers keep their spec's own base URL.
- A product need not exist in every environment: without an address there it gets no projects and its domains do not run; API layers whose spec is configured elsewhere declare one skipped case with the reason.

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

How to use it: [api-layers.md](api-layers.md).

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

## Lenses: one journey, many results

A lens is a non-functional check that runs over the functional journeys you already have, on every page a journey opens (`openPage`). No separate suites, no duplicated tests (#74).

| Lens         | Module       | Checks                                                                                                             | Red                                                    | Amber                       |
| ------------ | ------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | --------------------------- |
| `render`     | `render`     | TTFB, FCP, LCP, CLS per page as metrics with budgets (defaults 800 ms, 1.8 s, 2.5 s, 0.1)                          | metric over budget                                     | —                           |
| `a11y`       | `a11y`       | axe-core, WCAG 2.0/2.1 A and AA                                                                                    | critical, serious                                      | moderate, minor             |
| `responsive` | `responsive` | viewport matrix (375, 768, 1440 px): horizontal scroll, controls pushed off-screen                                 | horizontal scroll                                      | off-screen controls         |
| `visual`     | `visual`     | page screenshot at page-ready vs its reviewed baseline (`clients/<client>/visual/<platform>-<project>/<Page>.png`) | over `maxDiffPixelRatio` (1%) changed, or size changed | baseline created or updated |

Turn lenses on in the client config; red findings fail the journey only when the lens is enforced:

```ts
lenses: {
  render: { enforce: true, options: { budgets: { lcp: 2_000 } } },
  responsive: { enforce: true, options: { viewports: [{ name: 'mobile', width: 360, height: 740 }] } },
  a11y: { options: { exclude: ['#third-party-widget'] } }, // report only
},
```

For a one-off look without changing config: `KEYSTONE_LENSES=a11y,render npm run test:web` (report mode). The summary shows one line per lens (`Lenses: a11y 4 pages (2 red (report only), 1 amber) · render 4 pages (clean)`), findings appear as amber or failures, and render values land in the results model as metrics. Start in report mode, fix or register the baseline, then enforce. Automated accessibility rules cover part of WCAG only; manual audits remain part of the strategy.

**Visual baselines** are part of the client workspace and reviewed like code. A missing baseline is created on first run (amber: review and commit it); after an intended UI change, refresh with `KEYSTONE_VISUAL_UPDATE=1` and review the diff in the pull request. Fonts and rendering differ between operating systems, so baselines are kept per platform; record and compare them on one target, normally the container (`npm run ks -- run --target container`), which is Linux everywhere. Mask dynamic regions with `options.mask` (selectors); a failure attaches expected, actual and diff images.

## Network control: mocks and recordings

The `network` fixture (web module) controls what the journey's page receives (#112):

| Call                                           | Use                                                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `network.mock(url, { json, status, delayMs })` | Known data for a UI state (empty list, error banner, slow service) without preparing the backend           |
| `network.fail(url, 'timedout')`                | Resilience: how the UI behaves when a dependency is down                                                   |
| `network.har(name, { url })`                   | Replay recorded traffic from `clients/<client>/network/<name>.har`; record it with `KEYSTONE_HAR_UPDATE=1` |

- Keep `url` narrow (one service), so the rest of the journey still exercises the real system.
- A missing recording is an error, never a silent live run; requests the recording lacks are aborted.
- Recordings are scrubbed of cookies and auth headers when written, contain synthetic data only (DAT-001), and are reviewed like code.
- Mocked journeys prove the UI; contracts with the real service stay covered by the API layers, so a mock never hides drift.

## Load tests as cases

Load runs through the `perf` module with k6 (ADR 0012), as ordinary Keystone cases: tagged, selected by the run policy, reported in the summary and results model.

```ts
test(
  'owners and vets stay fast under smoke load',
  { tag: ['@regression', '@domain:owners'] },
  async ({ perf }) => {
    const result = await perf.run('owners-browse', { budgets: { p95: 300, errorRate: 0 } });
    expect(result.requests).toBeGreaterThan(0);
  },
);
```

- Scripts live in `clients/<client>/perf/<name>.js` and read `__ENV.BASE_URL` (the client's API base URL).
- Profiles: `smoke` (default, 2 VUs for 10 s) and `load` (20 VUs for 2 min); pick with `PERF_PROFILE=load`, define more under `modules.perf.profiles`.
- Budgets: p95, p99, error rate and minimum throughput, as metrics in the results model; over budget fails the case. k6 thresholds in the script also fail it.
- Runner: a local `k6` binary when installed, otherwise the pinned `grafana/k6` image on the container runtime; `localhost` URLs are reached through the host gateway.
- Load cases run one at a time (`perf` project) and never in PR checks; smoke at `pre-stage` and `stage`, load profiles on a schedule or before releases, against an environment sized for it.

## Security baseline as a case

The `security` module runs an OWASP ZAP baseline (spider for a bounded time, then passive rules only; no attacks, so it is safe on shared environments) as an ordinary case:

```ts
test(
  'shop has no high-risk findings in the ZAP baseline',
  { tag: ['@regression', '@domain:shopping'] },
  async ({ security }) => {
    const alerts = await security.baseline(); // client web base URL; failOn from config (default high)
    expect(alerts.filter((a) => a.risk === 'high')).toEqual([]);
  },
);
```

- Findings at or above `failOn` fail the case with ZAP's remediation; lower ones are amber; counts per risk are metrics; the JSON and HTML reports are attached.
- Accepted risks live in `modules.security.accepted` with plugin id, reason, reviewer and expiry; an expired acceptance counts again.
- Runs in the pinned `zaproxy/zap-stable` image (about 3.6 GB on disk; remove with `docker image rm zaproxy/zap-stable:<tag>` when not needed). Never in PR checks: at `pre-stage`, `stage` and nightly.
- A baseline is the floor, not a security test strategy: authorization and injection cases are written per domain from the spec, and active scans or penetration tests are separate, approved activities.

## Mobile: one contract for web, native and hybrid

The `mobile` module (ADR 0013) runs the client's existing web journeys on phone and tablet emulation; no new tests:

```ts
modules: { mobile: { devices: ['Pixel 7', 'iPhone 15'], tags: ['@smoke'], engine: 'chromium' } },
```

- One project per device (`mobile-pixel-7`, …), running `tests/web` cases with the chosen tags; lenses (render, a11y, responsive, visual) run on each profile too.
- Emulation covers viewport, touch, user agent and pixel ratio. It is not real-device coverage: project names say `mobile-`, and Safari rendering needs `engine: 'webkit'` or a device cloud.
- **Native apps** (#27): Appium 2 with WebdriverIO, one `mobile-native-<platform>-<device>` project per entry in `modules.mobile.native` (platform, device, app, capabilities, tags), running `tests/mobile` cases through the `nativeApp` fixture; locators live in screen objects (`ui/*.screen.ts`, accessibility ids first) and tests use flows. Local emulators and simulators by default; a device cloud is an adapter. Proven on Acme's forge-mobile (GitNex on an Android emulator).
- **Hybrid apps** (#567): `inWebview(app, steps)` waits for the app's webview context, runs the steps with web locators on the page inside the app, and always returns to the native context. Proven on the proving ground with ApiDemos' WebView screen (`sh compose/apps.sh`; Appium started with `--allow-insecure chromedriver_autodownload` so the matching Chromedriver is fetched).
- **iOS** uses the same contract through the XCUITest driver on the simulator (#566).
- Every native and hybrid case reports into the same results, tags, gates and dashboards as web and API cases.

## Results from other tools

Tools a client keeps report through Keystone's summary instead of separate dashboards (#199):

| Command                                                   | Source                                                                              |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `npm run import:results -- junit <file> --name cypress`   | Cypress, Selenium/WebdriverIO, JMeter, Newman, pytest, Jest (their JUnit reporters) |
| `npm run import:results -- k6 <summary.json> --p95 800`   | k6 `--summary-export`                                                               |
| `npm run import:results -- zap <zap.json> --fail-on high` | ZAP baseline JSON                                                                   |

Run it after the Playwright run; cases land in `reports/imported/<name>.json` (results model) and the summary gains their counts, failures and an "Imported" line.

## Synthetic monitors

Tag read-only journeys `@monitor`; `RUN_TRIGGER=monitor` runs only those against the target environment (usually production) on a schedule (`templates/ci/monitor.yml`). Monitor runs are read-only by construction: the API client refuses POST, PUT, PATCH and DELETE (`MONITOR_READ_ONLY`) and pages abort non-GET requests, so a journey that tries to write fails instead of changing production. Results flow through the same summary, notifiers and trends, so a production regression reaches people the same way a test failure does.

## Test packs and the tester platform

A client framework starts from test packs chosen by its needs and wants (ADR 0015): `TEST-STRATEGY.md` lists them, `npm run ks -- rules explain --client <c>` shows why each was chosen, and `keystone.rules.json` records the client's deviations with a reason and an owner. Testers then finish the packs:

| Command                                                                     | Use                                                                                                |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run ks -- pack add <pack> --client <c> --reason … --owner …`           | add a pack later (e.g. visual sign-off); new scaffolds only, nothing written by testers is touched |
| `npm run ks -- case new --client <c> --domain <d> --pack <pack> --name "…"` | a new case scaffold from the pack's template                                                       |
| `npm run ks -- matrix --client <c>`                                         | completion per domain and level: finished `.spec.ts` against open `.scaffold.ts`                   |

Reuse and maintainability come from the structure, not discipline: shared flows, factories and screen definitions per domain; generated code regenerated, never edited; lint and test-quality gates on every change.
