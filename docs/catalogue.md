# Capability catalogue

Generated from code by `node scripts/catalogue-doc.mjs` (checked in `npm run verify`); do not edit by hand. Use it to scope an engagement: what a client gets today, with which tool, and what is planned.

## Capabilities

| Capability | Level | Default tool | Alternatives | Status |
| --- | --- | --- | --- | --- |
| Web UI functional | UI system | Playwright + TypeScript | cypress (client already runs Cypress at scale); selenium (client already runs Selenium or needs Java/C#/Python) | built (`web`) |
| API functional (L3, L4) | API / service | Playwright request + zod | postman (existing Postman collections); rest-assured (JVM teams to keep); karate (JVM BDD teams) | built (`api`) |
| API layers L0–L2 from OpenAPI | Contract | Generated from OpenAPI (zod/Ajv) | schemathesis (spec fuzzing wanted); pact (no spec; consumer-driven contracts) | built (`api-layers`) |
| Consumer-driven contracts | Contract | Pact | — | planned #113 |
| Load and performance | System | k6 (ADR 0012) | jmeter (client standard or protocol breadth); gatling (very high load on JVM); locust (Python teams); artillery (existing Artillery suites) | built (`perf`) |
| Mobile app performance on handsets | System | AT&T Video Optimizer + Perfetto (Android), Xcode Instruments (iOS) | android-studio-profilers (interactive investigation of a finding); luciq (the client already runs Luciq (formerly Instabug) in production) | planned #561 |
| Page rendering (Web Vitals) | UI lens | Playwright (Navigation Timing, Web Vitals observers); Lighthouse CI | webpagetest (deep waterfall analysis) | built (`render`) |
| Accessibility | UI lens | axe-core | pa11y (existing Pa11y setup) | built (`a11y`) |
| Responsive layouts | UI lens | Playwright viewport matrix | — | built (`responsive`) |
| Visual regression | UI lens | Keystone visual lens (Playwright screenshots, pixel diff) | applitools (AI diffing at scale); percy (existing Percy); chromatic (Storybook component library) | built (`visual`) |
| Security (DAST, authorization, injection) | System | OWASP ZAP baseline (passive) as a case; spec-driven authorization and injection tests per domain | burp (manual penetration support) | built (`security`) |
| Mobile web (device emulation) | UI lens | Playwright device emulation (ADR 0013) | browserstack (real-device browsers) | built (`mobile`) |
| Mobile native and hybrid | UI system | Appium 2 (WebdriverIO) | maestro (fast authoring); detox (React Native) | built (`mobile`) |
| Cross-browser and device | UI system | Playwright projects | browserstack (real devices contractual); saucelabs (existing Sauce contract) | built (`web`) |
| Localization | UI lens | Playwright locale matrix | — | planned #114 |
| Resilience and fault injection | System | Playwright route faults | toxiproxy (faults below the browser) | built (`web`) |
| Privacy and compliance | System | Keystone compliance checks | — | planned #287 |
| Data and database validation | Integration | SQL/NoSQL clients behind a port | great-expectations (data pipelines) | built (`data`) |
| Events and messaging | Integration | kafkajs/amqplib/AWS SDK behind a port | asyncapi (event contracts exist) | planned #48 |
| Email and one-time codes | Integration | Mailpit container + IMAP port | — | built (`mail`) |
| Synthetic monitoring (shift-right) | Production | Keystone journeys in monitor mode | — | planned #286 |

## Modules

| Module | Version | Status | What the client gets |
| --- | --- | --- | --- |
| `a11y` | 1.0.0 | experimental | Accessibility lens: axe-core over every page a journey opens (WCAG 2.x A/AA by default). |
| `api` | 1.1.0 | stable | HTTP API testing: typed client, pluggable auth, schema contracts, per-request timing metrics and redacted failure evidence. |
| `api-layers` | 1.4.0 | experimental | API layers L0 stability, L1 coverage and L2 contract, generated from OpenAPI at run time. |
| `auth-session` | 1.0.0 | experimental | Sign in once per role, reuse the browser session; credentials from secrets, never code. |
| `data` | 1.1.0 | experimental | Test data: typed factories with run-unique synthetic values, automatic cleanup, and database checks at the source. |
| `mail` | 0.1.0 | experimental | Email and one-time codes end to end: a unique address per test, wait for the message, read its code or link. |
| `mobile` | 0.3.0 | experimental | Mobile web on phone and tablet emulation, real browsers on device clouds (#116), native and hybrid apps through Appium 2 (ADR 0013). |
| `perf` | 1.0.0 | experimental | Load tests as Keystone cases: k6 scripts run locally or in a container, results as metrics with budgets. |
| `render` | 1.0.0 | experimental | Render lens: navigation timing and Web Vitals (TTFB, FCP, LCP, CLS) per page, with budgets. |
| `responsive` | 1.0.0 | experimental | Responsive lens: each page re-checked at a viewport matrix for horizontal overflow and clipped controls. |
| `security` | 1.0.0 | experimental | Security baseline: OWASP ZAP spider and passive scan as a Keystone case; findings by risk, accepted risks expire. |
| `visual` | 1.0.0 | experimental | Visual lens: each page compared with its reviewed baseline screenshot at page-ready. |
| `web` | 1.5.0 | stable | Browser UI testing: page objects, components, page fixtures, ready-time metric, failure DOM capture and a client-agreed test-id attribute, network mocks and HAR record/replay, screen definitions with healing locators. |

## Adapters

| Adapter | Kind | Select in keystone.json | Status | What it does |
| --- | --- | --- | --- | --- |
| `azure-devops` | ci | `ci/azure-devops` | experimental | Detects Azure Pipelines runs (branch, commit, reason, build URL). |
| `gitea-actions` | ci | `ci/gitea-actions` | experimental | Detects Gitea and Forgejo Actions runs (open source forges; GitHub-compatible workflows). |
| `github-actions` | ci | `ci/github-actions` | experimental | Detects GitHub Actions runs (branch, commit, trigger, run URL). |
| `gitlab-ci` | ci | `ci/gitlab` | experimental | Detects GitLab CI runs (branch, commit, pipeline source, job URL). |
| `jenkins` | ci | `ci/jenkins` | experimental | Detects Jenkins runs (branch, commit, build URL). |
| `mongodb` | data-source | `data-sources/mongodb` | experimental | MongoDB and FerretDB checks (mongodb driver): find only, bounded. |
| `mysql` | data-source | `data-sources/mysql` | experimental | MySQL and MariaDB checks (open source, mysql2 driver): parameterised, read-only by default. |
| `postgres` | data-source | `data-sources/postgres` | experimental | PostgreSQL checks (open source, pg driver): parameterised, read-only by default. |
| `browserstack` | device-cloud | `device-clouds/browserstack` | experimental | BrowserStack real devices (Appium) and remote browsers (Playwright connect). |
| `lambdatest` | device-cloud | `device-clouds/lambdatest` | experimental | LambdaTest real devices (Appium) and remote browsers (Playwright connect). |
| `saucelabs` | device-cloud | `device-clouds/saucelabs` | experimental | Sauce Labs real devices and emulators (Appium); regional data centres. |
| `mailosaur` | mailbox | `mailboxes/mailosaur` | experimental | Mailosaur cloud inboxes (<server>.mailosaur.net) for shared environments that send real email. |
| `mailpit` | mailbox | `mailboxes/mailpit` | experimental | Mailpit local email catcher (HTTP API); for systems under test sending to its SMTP port. |
| `mattermost` | notifier | `notifiers/mattermost` | experimental | Run outcome to Mattermost (open source) or Rocket.Chat via an incoming webhook; failures only by default. |
| `ntfy` | notifier | `notifiers/ntfy` | experimental | Run outcome as a push notification through ntfy (open source); failures only by default. |
| `slack` | notifier | `notifiers/slack` | experimental | Run outcome to Slack via an incoming webhook; failures only by default. |
| `teams` | notifier | `notifiers/teams` | experimental | Run outcome to Teams as an Adaptive Card; failures only by default. |
| `webhook` | notifier | `notifiers/webhook` | experimental | Run outcome as signed JSON to any HTTP endpoint (n8n, Node-RED, internal services). |
| `issue-bundle` | reporter | `reporters/issue-bundle` | experimental | Writes a ready-to-file defect bundle per failed case: context, failing step, evidence, reproduce command. |
| `json-results` | reporter | `reporters/json` | experimental | Writes the normalized results model to a JSON file. |
| `aws-secrets-manager` | secrets | `secrets/aws-secrets-manager` | experimental | AWS Secrets Manager (name or ARN, #field for JSON) through the AWS CLI; OIDC roles in CI. |
| `azure-key-vault` | secrets | `secrets/azure-key-vault` | experimental | Azure Key Vault secrets (name or vault/name, #field for JSON) through the Azure CLI; OIDC in CI. |
| `bitwarden` | secrets | `secrets/bitwarden` | experimental | Bitwarden Secrets Manager secret ids through the bws CLI; machine account tokens in CI. |
| `gcp-secret-manager` | secrets | `secrets/gcp-secret-manager` | experimental | Google Cloud Secret Manager (name@version, #field for JSON) through gcloud; workload identity in CI. |
| `hashicorp-vault` | secrets | `secrets/hashicorp-vault` | experimental | HashiCorp Vault KV v1/v2 (path#field) over HTTPS; short-lived tokens from OIDC/JWT in CI. |
| `infisical` | secrets | `secrets/infisical` | experimental | Infisical (open source) secrets through its CLI; machine identities in CI. |
| `macos-keychain` | secrets | `secrets/macos-keychain` | experimental | macOS Keychain generic passwords (service or service/account) for local development. |
| `onepassword` | secrets | `secrets/onepassword` | experimental | 1Password secret references (op://vault/item/field) through the op CLI; service accounts in CI. |
| `azure-test-plans` | reporter | `test-management/azure-test-plans` | experimental | Results to Azure Test Plans against the test points of a plan and suite. |
| `kiwi-tcms` | reporter | `test-management/kiwi-tcms` | experimental | Results to Kiwi TCMS (open source): a run in a plan and build, one execution per case. |
| `qase` | reporter | `test-management/qase` | experimental | Results to Qase (free plan): a run with the mapped cases and their results. |
| `testlink` | reporter | `test-management/testlink` | experimental | Results to TestLink (open source) through its XML-RPC API, per test plan and build. |
| `testrail` | reporter | `test-management/testrail` | experimental | Results to TestRail: a run with the mapped cases and one result each. |
| `xray` | reporter | `test-management/xray` | experimental | Results to Jira Xray (Cloud or Data Center) as a Test Execution against Jira test keys. |
| `azure-boards` | tracker | `trackers/azure-boards` | experimental | Azure Boards: reads epics, stories, tasks and bugs; files Bug work items and comments. |
| `gitea-issues` | tracker | `trackers/gitea` | experimental | Gitea and Forgejo issues (self-hosted, open source): reads tickets; files and comments on defects. |
| `github-issues` | tracker | `trackers/github-issues` | experimental | GitHub Issues: reads issues as epics, stories, tasks and bugs; files and comments on defects. |
| `gitlab-issues` | tracker | `trackers/gitlab` | experimental | GitLab issues (gitlab.com or self-managed): reads tickets; files and comments on defects. |
| `jira` | tracker | `trackers/jira` | experimental | Jira Cloud: reads epics, stories, tasks and bugs; files and comments on defects. |
| `linear` | tracker | `trackers/linear` | experimental |  |
| `redmine` | tracker | `trackers/redmine` | experimental | Redmine (self-hosted, open source): reads issues by tracker; files defects and adds notes. |
