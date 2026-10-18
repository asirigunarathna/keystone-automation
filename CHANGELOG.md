# Changelog

Format: [Keep a Changelog](https://keepachangelog.com), versioning: SemVer.

## [Unreleased]

### Added

- Every test run visible in the control room (#665): a live reporter writes each local run's events (`~/.keystone/logs/runs`, last 20 kept, never in CI) and a **Test runs** pane (2×2, second screen) shows active and recent runs, local and CI: progress, the test running now, results by project, failures with expected and actual, and the video of a failed browser test. The board's milestone picker filters the Milestones view itself (one milestone expands with every card). `control-room test` now runs in watch mode (`KEYSTONE_WATCH`, 400 ms per action through launch options) so browser and phone tests can be followed in their viewers.
- Client demo per release (#663, `docs/demo-releases.md`): `ks delivery refresh` archives every branch of the demo repository as a tag (verified against the remote before anything is removed), closes open pull requests with a link to their tag, deletes other branches, purges Actions caches and installs the release from zero — Keystone at tag `v<keystone>` runs its own generator on the recorded profile with an empty npm cache — as an `install/v<x.y.z>` pull request; `--finish` tags `v<x.y.z>`, publishes the release and replaces the local checkout with a fresh clone. keystone-acme is archived; `keystone-ai-dlc-demo` is the one client demo, and the control room's client dashboard and Operations feed follow it.
- Control room Operations pane and layout (#640): `scripts/ops-feed.mjs` (started and stopped with the room, every 2 min, REST only) feeds CI/CD runs marked LOCAL or CLOUD with runners and queue, open pull requests and their checks, container health and memory, the local model, lanes, the last day's alerts and the agents' conversation into one pane, replacing the Notifications and Conversation panes. Four columns, two rows a screen: Browser viewer 2×2 · Mobile · Operations, then Workbench, client dashboard and board 2×2 each. The board opens on a Milestones view: per milestone, progress, counts, due date, release card, what awaits the owner's sign-off, Hold, open P0s and work in flight; a click opens its cards. `board -- pending` also withdraws Pending once the owner has moved a card on.
- The Keystone board in the control room (#640): a 2×2 pane of cards by status, milestone filter (0.10.0 by default), search, proposed and owner-decision chips, each card opening on GitHub; fed by `npm run board -- feed`, refreshed on `control-room up` or `control-room board`. A board field **Decision** (Go, Review, Rework, Hold, Cancel) is the owner's alone: scripts refuse to write it except **Pending** (awaiting the owner's sign-off: `npm run board -- pending` marks every card in review, and the pane filters them under "awaiting my sign-off"), and `npm run board -- decisions` lists it with one-word owner comments ("Go!") for agents to act on.
- The Keystone board in the control room (#640): a 2×2 pane of cards by status, milestone filter (0.10.0 by default), search, proposed and owner-decision chips, each card opening on GitHub; fed by `npm run board -- feed`, refreshed on `control-room up` or `control-room board`. A board field **Decision** (Go, Review, Rework, Hold, Cancel) is the owner's alone: scripts refuse to write it, and `npm run board -- decisions` lists it with one-word owner comments ("Go!") for agents to act on.
- Notifications in the control room (#640): an ntfy server (pinned v2.28.0, loopback 127.0.0.1:6902, 7-day message cache) receives Keystone's ntfy notifier and shows runs and alerts in a Notifications pane; `npm run control-room -- notify` proves the path end to end through the real adapter. Slack, Teams and Mattermost keep their adapters and need only a webhook secret.
- SuperTest suites run (#639): `keystone adopt` finds a project whose package.json uses SuperTest, ports it, installs its own dependencies when missing and runs it under the team's test runner (Vitest, Jest or Mocha, read from package.json) with a JUnit reporter; results are imported with failures' expected and actual, and the suite's exit code kept.
- Core Web Vitals under load (#639): a k6 script that imports `k6/browser` runs in the pinned `grafana/k6:2.3.0-with-browser` image with its own scenarios (API users beside a browser user, sized by the profile as `VUS` and `DURATION`, the page at `WEB_URL`); LCP, INP and CLS at p75 are judged against budgets that default to Google's "good" thresholds (2500 ms, 200 ms, 0.1) and appear in the summary's performance line. Example: the proving ground's `shop-vitals` measures Juice Shop's home page while Petclinic's API is under load.
- Bruno collections run (#639): `keystone adopt` finds a Bruno collection (a folder with `bruno.json`), ports it with all its `.bru` files and runs it with `bru run` from inside the collection; its JSON results (Bruno CLI 4.x) are imported with each assertion as a step, failures with expected and actual, and the suite's own exit code kept.
- Keystone workbench (#640): `npm run workbench -- up` opens a browser desktop over KasmVNC (`kasmweb/vs-code:1.18.0` pinned by digest) at https://localhost:6901 with VS Code, opencode 1.18.34 on the host's Ollama, AI-DLC 2.11.0 and, optionally, the Claude Code extension; Node and Bun pinned by checksum; the local repository mounted in; localhost only; password generated into the macOS Keychain.
- Keystone control room (#640): `npm run control-room -- up` serves one browser tab (http://localhost:6900) and one login (the workbench's Keychain password; nginx gets a hashed copy). nginx is the front door for every pane on a path — the workbench desktop (KasmVNC, websockets included), Qwen Code's live events, the instructions each agent was given, Ollama's loaded models and Keystone's activity — so nothing else is published. Panes come from `ci/control-room/panes.json`, all the same size, arranged to fit the window; a pane's title takes it full screen.
- Releases publish themselves (#638): a tagged release's GitHub Release carries its CHANGELOG section as notes and keystone-qe built for every AI-DLC harness (Claude, Codex, Copilot, Cursor, Kiro, Kiro IDE, opencode) from the plugin the real-AI-DLC proof has just passed (`KS_BUNDLES=1 npm run aidlc:proof`); teams install a bundle through their host.
- `npx keystone aidlc remove [--harness <h>]` (#638): the undo of init — switches keystone-qe off in AI-DLC (its contributions are stripped; re-enabling restores them) and deletes the plugin; the team's Testing Posture stays. `npx keystone qe-check <id>` (#635): the neutral name of the same QA/QE checks for lifecycle frameworks other than AI-DLC; `aidlc-sensor` stays.
- `npm run aidlc:proof` and the `aidlc-proof` workflow (#635): keystone-qe is proven against the released AI-DLC clients install (v2.11.0) in a container (validates, composes idempotently on Claude Code, Cursor and opencode, `keystone aidlc init` builds and composes, the test-first route compiles, every check fires with findings, an absent Keystone reports unavailable, doctor passes, `keystone aidlc remove` switches it off and deletes it); 16 assertions, exit 1 on the first that fails.

### Fixed

- Package CLIs and the generator find npm where Homebrew installs it (`/opt/homebrew/lib`), apart from the Cellar's node binary, when a script runs outside `npm run` (#663).
- Placeholder environments (#638): a test aimed at a reserved example address (RFC 2606/6761: `example.com`, `.test`, `.invalid` …) is reported not run with its reason — the environment, the host and the way out — instead of failing as unreachable; `KEYSTONE_REQUIRE_ENV=1` makes it an error for CI. The run summary lists every not-run reason, says NOT RUN when nothing executed instead of PASSED, and names the requirements the run did not test.
- Local runners (#633): `serve` checks the Docker-in-Docker engine before every job (it had stopped and every container step failed), and the runner image is tagged by its Containerfile's content so a change is built, with superseded images pruned.
- keystone-qe on the AI-DLC 2.11.0 release (#638): the plugin used two unreleased AI-DLC features (a contribution to a core agent, a stage `ars` key) and `keystone aidlc init --harness` composed through `engine plugin sync`, which 2.11 keeps for host-installed plugins, so install failed on the released AI-DLC. The agent guidance moves into the code-generation and build-and-test contributions, `init` builds with the project's own harness tools and runs the built plugin's compose hook, and the proof pins the release instead of an unreleased commit.
- Estate audit (#633): the local runner image carries the Docker Compose plugin (pinned v5.6.0), so CI's proving ground starts its systems under test; the cleanup workflow can check out the private repository; `scripts/container.mjs` prunes runner images and `node_modules` volumes of older lockfiles; promotion PRs carry conventional titles; every Keystone release rolls out to every client framework repository with a defined branching model (`docs/branching.md`).

## [0.9.3] - 2026-10-17

### Fixed

- The proving ground's search waits for the search box and the results route instead of a one-off visibility check; it failed in 1 of 3 loaded gate runs (#628).
- keystone-qe checks report once per stage, on its primary deliverable, instead of repeating each finding on every file (a release gate ran once per Build and Test deliverable); `aidlc init --posture tdd` writes each posture field on one line so AI-DLC's Testing Contract keeps the whole ordering (#626, found in the live demo).
- keystone-qe sensors named `npx keystone aidlc-sensor` as their command; AI-DLC runs only worker scripts and records a failed start as a pass, so they never evaluated. Each sensor now ships a worker that runs the project's Keystone, fires at the gate, and the release gate blocks (#622). The sensor CLI reads one intent's record, not every intent's (#622).

### Added

- Keystone AI-DLC (#622, ADR 0024): the `keystone-qe` plugin becomes a QA/QE-first, test-driven distribution on the open AI-DLC core — scope `keystone-qe-tdd`, stage `keystone-qe-test-design` (failing acceptance tests before code), agent `keystone-qe-test-architect-agent`, a Quality-agent instruction, a doctor check, and `npx keystone aidlc init --harness <h> --posture tdd` that builds and composes it. Proven in a container: validates, composes on Claude Code, Cursor and opencode, every sensor fires with findings.
- `npm run ui -- conformance --client <c>`: every page object opened in each desktop and phone project; a ready indicator that depends on the viewport, or a locator matching several elements, is an error before any test fails on it (#617). It found the proving ground's login page waiting on a transient welcome banner.

## [0.9.2] - 2026-10-17

### Added

- Keystone as the QA/QE plugin of AI-DLC (#607, ADR 0023): `npx keystone aidlc init` writes `keystone-qe`, an AI-DLC plugin (awslabs/aidlc-workflows) that adds Keystone's QA/QE steps to 14 core stages across every phase and five deterministic sensors — testability, traceability, test design, release gate, performance — answered by `npx keystone aidlc-sensor <id>`. Works with any coding agent AI-DLC supports and any cloud, or none.
- A product of a portfolio keeps its own test-id attribute (`systems.<name>.testIdAttribute`, core 1.25.0, additive), so each product's markup convention keeps Keystone's locator rule (#608). Acme's battleground gains forge-astronomy, a microservice commerce platform (OpenTelemetry Demo), with web, API, failure-flag and tracing cases.
- API tool parity, first slice (#501): `keystone import newman|bruno|hurl` keeps each assertion as a step with expected and actual; `npx keystone api-collection --spec … --name …` generates L0–L2 (no server error, documented status, response schema) as a Postman collection Newman runs and Bruno imports. Proven on Acme: forge-orders-api and Forge's API collections run by Newman in a container.
- Performance parity (#498, TPE-4): `perf.run(script, { tool, system })` runs k6, JMeter, Locust, Artillery or Gatling under the same workload profile (users, duration) and SLA profile (p95, p99, error rate, throughput), each in a pinned container (Gatling through the client's Maven project), and normalises every tool's own results to one summary with budgets. k6 also runs in its container by default (`PERF_EXECUTOR=local` for a local binary). Proven on Acme against forge-orders-api and forge-api with all five tools.
- Cypress at parity P3 (#72, TPE-3): `@keystone/runtime/cypress` registers the bridge in `cypress.config` and `@keystone/runtime/cypress/support` adds `cy.step(title, expected, body)` and `cy.metric(name, value, { unit, max })`; each spec's results reach the results model with tags, requirement and test-case ids, steps with expected and actual, retries, metrics with budgets and screenshots, run through the client's adapters and imported into the summary (`keystone import keystone`). Conformance proven from a real Cypress 16 run recorded in a container; Acme's pre-Keystone Cypress suite runs natively against forge-shop-web. Adoption ports JavaScript Cypress configs onto the bridge.
- QAOps operating model in every generated framework (#532, EVC-7): `QAOPS.md` with the loop as the client runs it (trigger, execute, report, learn and their commands), a RACI for the profile's operating model, the KPIs reviewed together and the first exploratory charter; every run summary ends with pipeline health over the last ten runs.
- Guided setup end to end (GEN-2, #487, #569): `npm run ks -- client new` now also asks a tool per capability (Keystone's open-source default or the peer the client runs), the tracker, and the test plan (lifecycle, operating model, approaches, roles, risks per domain, entry and exit criteria, quality characteristics, platforms, KPIs, estimation, integrity when regulated), each with a default; a client who accepts the defaults gets a framework with no planning gaps. The generator honours the chosen tools and wires the tracker adapter.
- Adoption (#569, GEN-2): `npx keystone adopt --repo <dir>...` reads the client's repositories and machine (read-only), maps each capability in their profile to the tool already in place (other tools stay peers, ADR 0019), ports existing suites — Postman/Newman, Cypress, k6, Robot Framework, pytest, JMeter — into `suites/<runner>/<repo>/` with a `suite:<name>` script that runs them in their tool and imports their results into the Keystone summary, and installs only what is missing (npm packages on confirmation; system toolchains shown as commands). `--port`, `--install`, `--yes`, `--only`.
- Manual test intelligence (#553): `npx keystone manual plan` gives each sprint story timeboxed exploratory, usability and accessibility-judgement charters and an automation verdict per acceptance criterion from rules (oracle, stability, cost, risk); `npx keystone manual session` records a session, which the requirement ledger counts as executed evidence in the required environment.
- End-to-end traceability (#554): `npx keystone trace --code-repo <dir>` builds one chain per requirement — story, commits, ledger verdict, deployments, production issues — and lists every broken or missing link; the tracker adapters read sprints (milestones) and bugs (core additive: `Ticket.sprint`).
- One CI/CD switch for hosted or local runners (#595): every workflow job in Keystone and in the client CI templates follows `KEYSTONE_RUNNER=local` (or a dispatch with `runner: local`); `npm run runner -- serve` keeps a fresh ephemeral runner container per job for one or more repositories, with a private Docker-in-Docker engine for jobs that start systems under test, never the host socket.
- Market and domain intelligence (#537, EVC-8, EVC-9 partly): `npm run market -- --refresh` reads the health of every open-source tool in the landscape over GitHub REST (archived, stale after a year without a push, slowing after six months, latest release), checks each tool-to-repository mapping, turns health, captured knowledge (#531) and recorded cited signals (`npm run market -- signal`) into gap proposals ranked against the SRS (evidence, distinct sources, whether the plan schedules it) plus domain terms no requirement covers. Weekly workflow (market.yml) with the proposal as artifact and job summary. The client assessment gains a Domain signals section: the health of the client's own tools. First run: 119 tools, 13 flagged (Spring Cloud Contract and Lost Pixel archived; WinAppDriver, WebPageTest and others stale); Dependency-Check moved to dependency-check/DependencyCheck.
- Requirement verification ledger (#535, TRC-7, TRC-8): `npx keystone requirements` reads the client's stories from their tracker (or a file), takes the acceptance criteria written in each as `AC-<n>:` lines, and gives every criterion and requirement a verdict — Verified, Partially verified, Failing, Stale, Unverified or Missing — from executed cases tagged `@ac:<requirement>/AC-<n>` in the required environment, naming the run, case, steps, commit and any filed defect. Code links (commits naming a criterion) and tags alone read Unverified; a story changed after its last run reads Stale. Core 1.23.0 (additive: the `@ac` tag). Proven on Acme's Forge stories: 8 criteria, 4 verified, 3 failing with their defects, 1 missing.

### Fixed

- Load cases run an unmeasured warm-up (one user, per profile: smoke 5 s, load 15 s) before the measured run, so a cold start never decides a budget (#615; PetClinic measured p95 329 ms cold, 69 ms after warm-up).
- A native mobile case without a reachable local Appium is skipped with its reason instead of failing; `KEYSTONE_REQUIRE_DEVICES=1` makes an absent device fail the run (#615).
- The proving ground's account header signals readiness by the basket, present on phones and desktops, not the desktop-only account menu (#615).
- The PII check now scans a client framework's own test code (domains, shared, perf, suites, manual), not only Keystone's layout, so DAT-001 holds in every client (#610).
- Every QA/QE rule names its source (#611): the 56 rules that had none now cite the book or standard that states them (xUnit Test Patterns, Continuous Delivery, ISO/IEC/IEEE 29148 and 29119, IEEE 1044, NIST SP 800-53, NIST AI RMF, CWE-798, SLSA, WAI-ARIA, GDPR) or the Keystone decision record that set them; a test fails on a rule without one.
- Rebuilding an unchanged client changes nothing (#608): the strategy counts the cases each pack plans rather than the files written in that run, and a test now rebuilds a client the team has worked on and requires zero changes.
- A rebuild no longer brings back any file of a pack the team already finished, starter scripts included (#608).
- The client lint preset knows Cypress's globals in Cypress suites and skips tool output (Gatling reports, Cypress screenshots and videos) (#72, #498).
- Selecting the shared CI projects no longer pulls in native-app and device-cloud projects through the isolated phase, which waits only for shared projects; device-bound projects run last in the chain (#600).
- Minified runtime builds no longer break browser-evaluated functions: `keepNames` injected a helper that `page.evaluate` sent to the page (#600; also latent in the locked build).
- The client lint preset knows Node's globals in the team's tooling scripts (`*.mjs`, `*.cjs`) (#600).
- Manual test plans compute a risk's exposure from its likelihood and impact (#553).
- A choice of Keystone's default tool over a kept peer brings Keystone's module back (#600).
- Insights load with an empty knowledge proposal queue (#600).
- A rebuild over a client repository never brings back a scaffold the team already finished as a `.spec.ts` (#600); found preparing Acme's rebuild.
- Load tests run even when a functional case fails (#585): perf is the teardown of a functional-phase marker instead of a dependent of every functional project, so it still runs last and alone but is no longer skipped; the passive security baseline runs with the functional projects. Reporters leave the internal marker out of results and counts. On Acme an unexpected failure had skipped perf and security ('4 did not run').

### Added

- Evidence center (#530): `npx keystone evidence` turns the client's own runs, defects and deployments into baseline vs now, verdicts against targets (direction alone is not judged: more defects found early is detection), least-squares forecasts with 95% prediction intervals and their confidence, time to target, and a BI dataset (`reports/evidence/*.csv`); nothing leaves the repository. The client dashboard gains an Evidence center tab. Insights keeps only each client's latest run's cases.
- Client ecosystem assessment (#489, ADR 0018): `npx keystone assess [--repo <dir>]...` reads repositories (languages, test tools, test files and UI objects, API specs, CI with its gates, compose and infrastructure) and, through the client's tracker adapter, their tickets; scores eleven dimensions 1–5 with their evidence (not assessed when nothing can show it), lists integrations to connect with the steps, sizes the route, and writes Markdown, HTML, PDF and JSON reports plus a profile seed; re-runs show progress. Acme: 4.4 of 5, route 3 days, three integrations to connect.

### Security

- SonarQube Cloud security findings fixed rather than accepted (#602): the MCP run tool passes only allowlisted triggers, targets and the client's own environment names to the command; the ZAP baseline writes to a throwaway volume handed to its own user and copies the reports out, so no host folder is world-writable; the runner image runs tests as the unprivileged `node` user (host user on Linux); the proving ground's private-network HTTP addresses carry a scoped, documented analysis exclusion; three regular expressions rewritten to match in linear time.
- Sealed IP layer (ADR 0022): the runtime ships the rule base and the catalogue data its tools read as one sealed file (`ip.sealed`, AES-256-GCM over deflate) instead of readable `rules/*.json` and `cli/data/*.json`; every build is minified; generated client strategies and decisions list applicable rule IDs and why each applies, without rule rationale. Clients pick it up when their delivery is rebuilt.
- Workflows and CI templates no longer paste dispatch inputs or event data into run scripts (script injection, SonarQube S7630): the deploy and after-deploy templates and the review workflow pass them through the environment, the deploy verification runs the installed Playwright instead of `npx` and records the deployment with the client's own `keystone deploy` (the template called a Keystone-repo script that client frameworks do not have), and a test checks every workflow and template (#261). Found by SonarQube Cloud on Acme's deploy workflow.

## [0.9.1] - 2026-10-12

### Added

- Deployments verify the deployed service (#261): `KEYSTONE_SERVICE` keeps only the projects that exercise that system (a further product's own projects, or the default projects of its kind); the deploy template takes the service and a `runner` input (hosted or local), and `npm run runner -- up --host-network` lets a local runner reach environments on the team's machine. Proven on Acme: deploying forge-shop-web verifies only its two smoke cases.

### Fixed

- Generated frameworks pass SonarQube Cloud's duplication condition (#577): `.sonarcloud.properties` leaves generated API clients (`*.generated.ts`) out of duplication detection; Acme's gate failed at 7.9% on two generated clients.

## [0.9.0] - 2026-10-12

### Added

- Hybrid apps (#567, mobile module 0.3.0): `inWebview(app, steps)` switches to the app's webview, runs web steps and always returns to native; proven on the proving ground with ApiDemos' WebView screen on the local emulator (`compose/apps.sh` pins the app and installs the driver without saving). Mobile documented as one contract for web, native and hybrid.
- Guided client setup (#487): `npm run ks -- client new` asks for client, systems, domains, facts, capabilities (suggested from systems and facts), tools, CI and cadence, with defaults and validation against the generator's schema (now shared in `scripts/lib/profile.mjs`), writes `profile.json` and offers to generate; `--from` edits an existing profile, `--answers` scripts it. Acme's profile reproduces exactly.
- Client dashboards per client (#557): one dashboard per loaded client from the same template, named from the client's profile, every client query filtered to that client; the loader reads only the client's own latest results and finds in-repo clients under clients/<name>. Proven with Acme and the proving ground side by side.
- Keystone review (#555): every pull request is reviewed against twelve rules from AGENTS.md, the test architecture and the rule base (`scripts/lib/review-rules.mjs`), in CI (`review` workflow, one comment updated on each push) and locally (`npm run review -- <pr> [--post]`), and labelled with the Keystone capabilities it touches.
- Backlog grooming (#558): `npm run groom` checks every open card against the Definition of Ready (summary, context, done-when, labels, track, milestone, priority, size, not XL, not proposed), finds likely duplicates and stalled work; Keystone 360's inbox shows new cards with a recommended release, gaps to fix, and release-date decisions with their groomed effort. Groomed 2026-10-12: 66 of 83 cards ready, XL cards split, #200 merged into #501, release plan with effort in docs/product/plan.md.
- Landscape (matrices 1.1.0): new capability 'Mobile app performance on handsets' (AT&T Video Optimizer, Perfetto, Jetpack Macrobenchmark, Android Studio profilers, Xcode Instruments, Firebase Performance, Luciq; #561); mitmproxy, Proxyman and Charles for traffic inspection, throttling and mocking (#562); Katalon Studio recognised for mobile and API (#563); Luciq and Firebase Performance as mobile observability peers (#564).
- Positioning, rigour inside the box and reach outside it (#557): `catalogue/test-dimensions.json` lists every test level, type and technique with its standard, governing rules and Keystone support; the client dashboard's 'What Keystone gives Acme' shows the matrix with the client's evidence (21 of 31 evidenced for Acme) and ten 'beyond testing' outcomes with evidence. Vision and strategy, product book 1.6.0 and sales brochure 1.1.0 carry it.
- Dashboards add the shared examples' measures: Keystone 360 'Code review and simplicity' (PR cycle median and p90, reviewed share, time to first review, open and stale PRs, PR size, SonarQube complexity, cognitive complexity per 1,000 lines, duplication, most complex files) and software delivery on 'Delivery and plan' (created vs completed, cycle time, work in progress, oldest open cards); Acme 'Automation' (runs by result, pass percentage, run time p95, time to green, flaky executions, results by test type, escaped defects by phase, coverage, flaky and slowest cases) and suite-health tiles.
- Decide in Keystone 360 (#556): a decision inbox lists every pending decision (proposed cards, owner decisions, release dates, pull requests, research proposals) with a rule-based recommendation and a link; clicking a summary opens its items, and **Record a decision** stores the owner's choice through a Metabase action; `npm run insights -- apply [--yes]` carries recorded decisions to the board (accept, drop, merge or defer a proposal; merge a green pull request; set a release due date) and logs the result. Client product defects moved to the client's dashboard.
- Capabilities tab (#557): a capability scorecard (tools built into the engine, reached, next release), the rule engine by where its rules originate, and the KPIs Keystone offers. Client dashboard: Decisions for Acme, and 'Keystone for Acme' with the KPIs measured against target, the capabilities and adapters selected, and the rules the framework is checked against.

### Fixed

- Platform coverage KPI (#559): a planned platform counts as tested when a passing project runs its engine or device (Chrome by Chromium, Safari by WebKit or an iPhone, Android by a Pixel); Acme showed 0% while running Chrome and iOS.
- Keystone 360 is a decision cockpit (#551): the first tab ranks decisions to make now (P1–P3, evidence and owner, derived by rules from the live data), shows targets as progress bars, and gives a seeded Monte Carlo release outlook (P50/P85/P95) on delivered cards only — with its confidence, and no date while history is too short to trust; further tabs answer one question each (delivery and plan, quality and proof, governance, coverage, clients, market and knowledge, library).
- Keystone 360 covers the product set (#551): ten tabs — overview scorecard (each measure against its target with a verdict), plan and release forecast, requirements and proof (Proven by tests / Claimed, not proven / Not built yet, with the test run the proof was read from), rules and standards, capabilities and tools (capability group → licence flow), SDLC stacks, KPIs, market and knowledge intake, document versions (book, brochure, matrices), delivery. Acme's dashboard gains health per product with a verdict, pass rate per run with its trend, and defect age by severity. The matrices' data is shared by the PDF and the dashboards (`scripts/lib/matrices-data.mjs`).
- Keystone matrices 1.0.0 (#548): `npm run matrices` renders a versioned PDF (docs/matrices) with three glance views generated from the catalogues and the plan: rule engine vs standards (catalogue/standards.json, 37 standards), adopter stacks across the SDLC (open source, free, commercial per integration category, with new planned categories: code quality, cloud discovery, observability, synthetic monitoring, feature flags, dashboards) and capabilities vs tools, each with its release and the gaps to add to the plan; checked in `npm run verify`.
- Live dashboards (#530, #542): `npm run insights -- up | load | provision | down` runs Postgres and Metabase locally (compose/insights.yaml, passwords in the Keychain), loads Keystone's and a client's quality data and provisions two dashboards from code — Keystone 360 and the client's portfolio (Acme: forge products) — with drill-through by product and domain; cases reproducing known defects are shown as such, not as new failures.
- Sales brochure (docs/marketing): `npm run brochure` renders the client-facing brochure with its own versions and history; only capabilities available today appear in the editions matrix, the rest under Coming next; counts come from the catalogue, rounded down. Shared versioning and validation for every published PDF (`scripts/lib/publish.mjs`); the brochure check runs in `npm run verify`.
- Keystone 360 dashboard (#542): `npm run dashboard` writes one page with requirements proven, SonarQube, tests, CI, tool parity, DORA for the IP, plan and forecast per release, book versions and knowledge intake; every number links to its source; unread sources are named, never shown as zero.
- Keystone's own SRS claims are proven (#536): `docs/product/srs-evidence.json` names the tests behind every Built or Partial requirement; `node scripts/srs-status.mjs --check` in `npm run verify` fails a claim whose tests are missing or failed (reports/srs-status.md).
- Defects reach the client's tracker (#486): `npx keystone defects file`; `@bug:` tags; `@isolated` cases run alone after the parallel ones; load and security projects run last; write layers delete what they create; `accessibilityViolations(page)` for gating tests. Proven on Acme's Forge: ACME-1..10 filed with evidence.
- Defects traced both ways (#485): `npx keystone defects trace` joins each defect to the cases that reproduce it (`@bug:<id>` tags or known failures naming it), their latest outcome and evidence files, and its tracker ticket (`ticket` in defects.json); verdicts reproduced, re-verify (its cases now pass), regressed (closed but failing), verified, not run, no reproducing case; and lists the failures no defect explains. `reports/defect-trace.md` and `.json`; `--strict` fails on anything needing attention.
- Knowledge and practice intake (#531): `npm run knowledge -- add <url|file>` records a web page, a YouTube talk (its published captions), a text or HTML file or an exported chat or agent session in `knowledge/sources`, matches the tools, metrics and QA/QE terms it mentions against the catalogue and the product book, and writes a cited proposal of what is new to `knowledge/proposals`; sources that cannot be read are recorded with the reason. Deterministic, no model. First intake: the seven QAOps sources behind book 1.2.0; its findings are applied in book 1.2.1.
- Product book version control: every published version is archived in `docs/product/versions/` and validated on render; `npm run verify` fails when the book changes without a new version.
- Trackers (#488): a `tracker` port reads the client's tickets (epics, stories, tasks, bugs, normalised from each tool's types, with parents) and files defects once per fingerprint, then comments on them. Adapters: GitHub Issues, GitLab, Gitea and Forgejo, Redmine (open source and free), Jira Cloud, Azure Boards, Linear; proven against stand-ins of each API, live proof on Acme's Forge (Gitea) with #486. Core 1.22.0 (additive).
- The QA/QE tool landscape is one file (#497): `catalogue/landscape.json` lists 214 tools across 32 branches as peers, with licence, integration status and the parity level proven by the conformance suite; the landscape in the product book is generated from it and checked in `npm run verify`; a ratchet keeps an open-source or free tool in every branch and the capability catalogue consistent with it.
- Tool parity is proven, not claimed (ADR 0019, #495): the engine contract (`src/core/engine/conformance.ts`) defines one reference scenario and checks per parity level; each tool bridge runs the scenario in its own tool and its level is computed from the results. Today: the Playwright bridge reaches P3 (statuses, failure messages, steps with expected and actual, tags to requirements, retries, evidence, metrics with budgets); JUnit-reporting tools (Cypress, Selenium, JMeter, pytest) reach P1 through import. Engine services (waits, healing, network control, sessions, data, workload and SLA profiles, baselines) are listed as unchecked until their cards add checks. Core 1.21.0 (additive).

### Fixed

- SonarQube Cloud clean (#484): commands run by absolute path (`scripts/lib/bin.mjs`), never through PATH; npm scripts instead of `npx` and `npm ci --ignore-scripts` in Keystone's and every client CI template; deliveries carry `package-lock.json` (`--no-lock` for offline rebuilds); per-run credentials for the Kiwi TCMS live check; bounded regular expressions, explicit sort comparators, validated MCP run inputs.

## [0.8.1] — 2026-10-11

### Fixed

- The design check judges the whole suite (#445): under a run trigger (a PR run selects @smoke and @sanity) it listed only those cases and reported the regression cases' techniques missing, failing client CI with `--strict`. It now lifts the trigger and quarantine filters when listing. Found in Acme's CI.

## [0.8.0] — 2026-10-11

Client adapters, open source first (ADR 0017), and the first portfolio client: every integration category offers an open-source or free option; secrets from any password manager or vault; results to six test management tools; database, email and fault-injection checks; deploy-triggered runs; client coding agents; Swagger 2.0; one client framework per product portfolio. Core 1.20.0. Mobile and device clouds ship as experimental code (live proof in 0.9.0).

### Added

- One client framework tests a portfolio of products (#472): `systems` in client config names further products (kind, domains, address per environment); each gets its own projects (`web-chromium-<system>`, `api-<system>`) running only its domains, the default projects leave them alone, and the api fixture and sign-in sessions use the project's address. Core 1.20.0 (additive); single-product clients are unchanged. A product absent from an environment (no address there) gets no projects and its domains do not run; API layers whose spec is configured only for other environments declare one skipped case instead of stopping collection; `env check` names the setting that does not resolve. The generator maps a profile's further systems, refuses a domain on two systems of one kind, and adds their projects to CI.
- Live test-management check (#117): `tm-live` workflow (on demand) starts Kiwi TCMS on a Linux runner (`compose/kiwi-tcms.yaml`, pinned by digest; the image needs x86-64-v3 and does not start under Apple Silicon emulation), seeds a product, plan, build and cases, and reports a Keystone run into it with the `kiwi-tcms` reporter, trusting Kiwi's own certificate. Live tests (`*.live.spec.ts`) run only with `KEYSTONE_LIVE=1`. The Kiwi reporter resolves the run manager to a user id.
- Swagger 2.0 specs drive the API layers and typed clients (#465, found by the pilot #47): a dependency-free converter (`scripts/lib/openapi3.mjs`, shipped with the CLI tools) turns Swagger 2.0 into OpenAPI 3 when the spec is cached — servers from host/basePath/schemes, definitions → components, body and formData → requestBody, produces/consumes → content, path parameters inherited, `x-nullable`, `file`. Gitea 1.24's spec converts to 452 operations and 211 schemas with no dangling references.
- Client teams connect their own coding agent (#46, ADR 0011, ADR 0017): `npx keystone agents init --agent <opencode|continue|goose|cline|claude|codex|copilot|vscode>` registers Keystone's read-only MCP server in the agent's project configuration and adds Playwright's planner, generator and healer agents where Playwright ships them; `agents list` shows licences, open source first (local models through Ollama cost nothing). `AGENTS.md` in every client repository sets the authoring rules; agent drafts are `*.draft.spec.ts` and the runner never runs them until a person reviews and renames them. Keystone itself calls no model.
- Database checks at the source (#118, open source first): the `db` fixture (data module 1.1.0) opens configured sources by name — `(await db('orders')).query('SELECT status FROM orders WHERE id = $1', [id])` — and closes them after the test. Core 1.19.0 adds the `data-source` port; adapters `postgres` (pg), `mysql` (MySQL and MariaDB, mysql2) and `mongodb` (MongoDB and FerretDB, find only), drivers installed by the client only when needed. Read-only twice over: single reading statements only, and the session itself is read-only at the database (`allowWrites` opts out, never for production). Connection URLs come from the secrets chain. Proven live against PostgreSQL 17.
- Open-source and free options in every integration category (#461, ADR 0017): `catalogue/integrations.json` lists each category's options with licence and status, and a test fails when a category has no built open-source or free option. New: notifiers `mattermost` (also Rocket.Chat), `ntfy` and `webhook` (HMAC-signed JSON for n8n, Node-RED or internal services); CI `gitea-actions` for Gitea and Forgejo (the GitHub workflow runs from `.gitea/` or `.forgejo/`); secrets `infisical`, with OpenBao served by the Vault adapter. The generator offers them through `constraints.ci`, `constraints.secrets` and the new `constraints.notifications`.
- What each environment is known for lives in data files (#257, api-layers 1.4.0): `environments/<env>/slow-routes.json` (per-operation wait budgets), `spec-deviations.json` (known spec inaccuracies reported amber with their reason and issue instead of failing) and `seed-data.json` (known parameter values, e.g. a record that exists there), validated when the layers load. The proving ground moves Petstore's text-as-JSON defects from known-failures into its deviations and reads pet 1 from the seed data; 33 API cases pass against Petstore.
- Email and one-time codes end to end (#260): the `mail` module (0.1.0) gives each test its own address (unique per test and retry), `mailbox.waitFor(to, { subject })` polls until the system's message arrives, and `codeFrom` / `linksFrom` read the code or link; the test's mail is deleted afterwards (DAT-002). Core 1.18.0 adds the `mailbox` port; adapters `mailpit` (local catcher; systems under test send to its SMTP port) and `mailosaur` (cloud inboxes for shared environments, MAILOSAUR_API_KEY). Proven live against a Mailpit container.
- Resilience through fault injection (#115): `network.faults` injects `slow` (latency, then the real dependency), `error` (a status for the first n requests, then recovery), `intermittent` (every nth request, deterministic) and `offline` on real dependencies; unfaulted requests fall back to mocks, recordings or the network, and each fault is annotated on the test. Proving ground: search recovers after one failed search and still answers when slow, against Juice Shop.
- GitHub orchestrates, this machine computes (#223): `npm run runner -- up | down` registers ephemeral self-hosted runners in a local container (official actions-runner image, one job each, no container socket, private repositories only, registration token through the environment); `ci.yml` sends its test job there only on a dispatch with `runner: local`.
- One source for environment settings (#263): `npx keystone env check` resolves every environment in `client.config.ts` and reports drift — an environment that does not resolve, two environments pointing a URL setting at the same system when one of them sets it (a copied block or a forgotten override), credentials written into config. `npx keystone env sync --env <env> --repo <owner/name> [--dry-run]` copies the keys an environment maps in its secrets adapters from the vault into that GitHub environment's secrets with gh; values travel on stdin only. Both run inside the test runner, so config loads exactly as in a run. Core 1.17.0 adds `environmentDrift`, `secretKeysFor` and `loadClientEnvironments`.
- CI storage cleanup (#262): `npx keystone cleanup` removes GitHub Actions artifacts older than two weeks and caches unused for a week (configurable, `--dry-run`), keeping caches that carry run history and deployment events; a weekly `keystone-cleanup` workflow in client repositories (actions: write only) and in the Keystone repository.
- Application deploys start Keystone (#261): a `deploy` run trigger (core 1.16.0; `@smoke` and `@sanity` by default) verifies the environment an application just deployed. GitHub client repos get `.github/workflows/keystone-deploy.yml` (started by `workflow_dispatch` with env, service, commit and version; one check per environment at a time; the outcome recorded for the DORA keys) and `ci/after-deploy.yml`, the job application repositories copy (a fine-grained token with Actions write on the test repository only), with the same call for any other CI. Open-source options (ADR 0017): GitLab (`deploy-verify` job on a pipeline trigger), Jenkins (parameterised job, `buildWithParameters`), Gitea and Forgejo (the same workflow, dispatched through their API), and Argo CD notifications for GitOps deployments; `DEPLOY-TRIGGERS.md` in every client repository.
- Results mirrored to the client's test management tool (#117), open source and free first (ADR 0017): `kiwi-tcms` (open source; JSON-RPC: a run in a plan and build, one execution per case with status and comment), `testlink` (open source; XML-RPC `tl.reportTCResult` per case, plan and build) and `qase` (free plan; run, bulk results, complete), beside the commercial `xray` (Jira Xray Cloud with API keys, or Data Center with a personal access token; one Test Execution per run), `testrail` (a run with the mapped cases, one result each, optional close) and `azure-test-plans` (results on the test points of a plan and suite, as Azure's automated runs do). Cases map through their `@tc` tag (the tool's key) or `options.ids`; a case run on several projects reports its worst outcome with steps, expected and actual, and the run link; unmapped cases are listed, never guessed. Tool failures stay run diagnostics. The profile's `constraints.testManagement` adds the adapter, off until its settings are filled in.
- Native and hybrid apps, and real browsers on device clouds (#27, #116, ADR 0013): the mobile module (0.2.0) adds `nativeApp`, one Appium 2 session per test through WebdriverIO (installed only by native suites), on a local Appium server or a device cloud; failures keep a screenshot and the screen source, outcomes reach the vendor dashboard, sessions always close; `a11y(id)` selects by accessibility id. `modules.mobile.native` lists devices (projects `mobile-native-*` over `tests/mobile`), `modules.mobile.cloud` runs the web journeys on real browsers through Playwright connect (projects `cloud-*`; left out with a warning when credentials are missing). Core 1.15.0 adds the `device-cloud` port; adapters `browserstack` (App Automate, Playwright), `saucelabs` (Appium, regional hubs) and `lambdatest` (Appium, Playwright). The profile's `constraints.deviceCloud` and a `mobile` system wire the config, WebdriverIO and the `DEVICES.md` guide.
- Client secrets from their password manager or vault (#32): seven secrets adapters behind the existing `SecretsProvider` port — `onepassword` (op CLI, service accounts), `bitwarden` (Secrets Manager, bws), `hashicorp-vault` (KV v1/v2 over HTTPS, OIDC/JWT tokens), `aws-secrets-manager`, `azure-key-vault`, `gcp-secret-manager` (cloud CLIs with OIDC or workload identity) and `macos-keychain` (local development). Only keys mapped in client config are fetched, each once per run; unmapped keys fall through to the environment; values never appear in errors or logs; CLIs run without a shell. Adapters now register in test workers too, so fixtures resolve secrets through the vault. The profile's `constraints.secrets` selects the provider: the generator adds the adapter (off until keys are mapped), the vendor's recommended GitHub Actions authentication (commented), and a `SECRETS.md` guide in every client repository.
- Locked library and client licences (#378, ADR 0016): the published library is minified with names kept and no source maps, and runs only with a valid client licence — an Ed25519-signed, offline entitlement (client, library range, expiry) committed as `keystone.licence` in the client repository (`KEYSTONE_LICENCE` overrides). The runner checks it once at run start and `npx keystone` before each tool; `npx keystone licence` shows the status. Warn 30 days before expiry, 14 days of grace after, then runs refuse to start; messages never print the licence. Core 1.14.0 adds `verifyLicence`. Owner tooling `npm run licence -- keygen | issue | verify`, runbook `docs/licence.md`; `ks delivery build` writes the recorded licence; CI proves a licensed client runs and an unlicensed one is refused. Running from source (the Keystone repository) needs no licence. The lock ships with 1.0.0: until then `keystoneRuntime.locked` is `false` and published builds stay unlocked, while CI builds and proves the locked path with `--lock`.

### Fixed

- The environment check no longer reports a secrets adapter's references (for example a Keychain `service/account`) as credentials written into config (#263, found in Acme).
- Shared responses are validated (#465, pilot finding): the L2 contract check and the typed-client generator follow response `$ref`s into components (`#/components/responses/…`), so a body is checked against its schema instead of an amber "no response schema", and the generated call keeps its schema. Large APIs no longer flood a domain with one scaffold per operation: starters for every operation of a spec up to 20 operations, otherwise for those named with `--scaffold`.
- Mail addresses are unique per run (#260, pilot finding): a test's address was the same on every run, so a system that refuses a known address (account registration) failed the second run. Addresses now carry a run token as well as the test and attempt (DAT-002).
- Client CI (#445): the GitHub Actions template runs the design check after the systems under test start, because listing tests loads API specs from them. Found in Acme's CI (#83).

## [0.6.2] — 2026-10-10

Client teams finish packs on real systems (#83, #170): what Acme's testers needed to complete their API, web, security and load packs against Juice Shop and Swagger Petstore, locally and in CI. api-layers module 1.3.0.

### Added

- Client teams finish API packs without Keystone source (#429): `defineApiLayers` takes `include` (operation path) so domains sharing one spec each declare their part (api-layers 1.2.0); `npx keystone api-client` generates typed API clients and L3 starters inside a client repo; the client GitHub Actions workflow runs like the proving ground (plain runner, browsers installed, systems started from the team's `compose/sut.yaml`, browser and API projects only, perf and security local). Found when Acme's testers started finishing packs (#83).

### Fixed

- Quarantine age KPI (#439) looks for `@quarantine` in test files only; guides that mention the tag no longer count as quarantined tests. Found in Acme's KPI report (#83).
- Generated API layer cases (#437) carry `@technique:contract`, so high-risk domains using API layers pass the design check without hand-tagging. Found by Acme's testers (#83).
- Client lint preset (#435): k6 perf scripts in client repos lint cleanly; the preset declares `__ENV`, `__VU` and `__ITER` for `perf/**/*.js`, and Keystone's own config takes them from the preset. Found by Acme's testers (#83).
- Generated API workflows (#433): L4 chains include only create operations with a JSON body (or none), so an upload is never chained; a failing step reports the response text instead of crashing on a non-JSON body. Found by Acme's testers (#83).
- Generated API write cases (#431): L0–L2 cases for write operations send numeric identifiers (body fields and path parameters) unique to the run, worker, operation and layer, so they never modify the spec's example records other tests read and never collide in parallel; read cases keep the examples. Contract breaks with a non-JSON body are classified as product failures. Found by Acme's testers with writes on (#83). api-layers 1.3.0.
- Runner container target (#410): perf and security projects, which start their own containers (k6, ZAP), are left out of runner-container runs and run natively, instead of failing; mounting the host's container socket would grant root-equivalent access (SEC-005). HAR replays move the recording's system origin to the running environment's, so a recording made against localhost replays against juiceshop:3000. The failure classifier labels a missing container runtime as environment, not product. Found in the 0.6.0 pre-stage gate.

## [0.6.1] — 2026-10-10

Dress-rehearsal fixes (#83): the first client delivery on the published library exposed five defects, fixed here. Library: design check and release gate; generator: client CI workflow, delivery runtime alias, first install.

### Added

- Client CI for GitHub Actions (#168): generated client repos on GitHub Actions get `.github/workflows/keystone.yml` with the shared gates (install with the built-in token once the package grants the repo read access, or a `KEYSTONE_PACKAGES_TOKEN` secret; lint, typecheck, design check reported on every run and strict on main, tests by run policy, release gate on main) and least-privilege permissions. Found in the Acme dress rehearsal (#83): GitHub clients previously got no pipeline.

### Fixed

- Release gate (#421): a run with no executed cases is CONDITIONAL with the risk "no cases executed", never GO; a verdict needs evidence (REP-004). Found in the Acme dress rehearsal (#83).
- Design check on a fresh delivery (#419): `npx keystone design` treats Playwright's "No tests found" as an empty list and reports what high-risk domains still need, instead of failing to list tests; the client workflow makes the check binding once the team sets `KEYSTONE_DESIGN_STRICT=true`, so a fresh delivery is not red on day one. Found in the Acme dress rehearsal (#83).
- Client CI on first delivery (#416): the GitHub Actions template runs `npm ci` when a lockfile exists and `npm install` otherwise, and onboarding says to commit the lockfile after the first install; fresh deliveries failed at `npm ci`. Found in the Acme dress rehearsal (#83).
- Client deliveries (#414): `delivery release` records and `delivery build` writes the library as `npm:@asirigunarathna/keystone-runtime@^x.y.z`, the alias `ks init --repo` uses; before, delivered repos asked npm for a bare `@keystone/runtime` range that no registry serves. Found in the Acme dress rehearsal (#83).

## [0.6.0] — 2026-10-10

Client ecosystem and QA engine (M5). Core API 1.13.0, api-layers module 1.1.0; CI adapters for Azure DevOps, GitLab and Jenkins; Slack and Teams notifiers; the QA rule engine (141 sourced rules, KPI catalogue, profile plan, defect, KPI, design and audit tools) and the client lint preset.

### Removed

- `client:export` and client branches (#365, ADR 0015): clients receive a generated framework repository on `@keystone/runtime`; CI's export check is replaced by a client framework check (build and pack the library, generate a client repository, install, typecheck, run `npx keystone matrix`).

### Added

- Proving ground error guessing (#402): three owners API cases reject telephone numbers as people type them (international format, dashes, a letter O for zero), giving the high-risk owners domain its experience-based technique; `npm run design -- --client proving-ground` reports no findings.

- Client repos enforce the lint rules (#406): the rules for client test code (layers AUT-001, locators AUT-002/003, test quality AUT-004/TQA-001/TQA-002, no model SDKs AIG-001) move into one preset, `templates/lint/client.mjs`, which Keystone's own config uses and the library ships as `@keystone/runtime/eslint`. Generated client repos get `eslint.config.mjs`, a `lint` script inside `verify` and the ESLint toolchain pinned to Keystone's; scaffolds are not linted until they become tests. CI's client framework check now lints the generated repo.
- Handover kit (#399, DEL-004): generated client framework repos ship `ONBOARDING.md` (day one, week one, the quality loop with `npx keystone` tools, upgrades), `CONTRIBUTING.md` (layers, locators, tags including `@technique` and `@risk`, oracles, data, known failures) and `GLOSSARY.md`, and the README points to local-first runs. The governance check in verify fails if the template loses any of them; manual-only `must` rules drop to 9.

- Remaining KPIs (#396): `npm run deploy` (`npx keystone deploy`) records deployments and recoveries in `reports/deployments.jsonl` with the commit time from git; `npm run kpis` now also computes the DORA keys (deployment frequency, lead time, change failure rate, recovery time, rework rate), SLO attainment and an upper bound on time to detect from `@monitor` runs, quarantine age and test maintenance ratio from git, changed-code branch coverage (lcov joined with `git diff`), Stryker mutation score, platform coverage, execution progress, security findings, customer-reported share (`reportedBy` on defect records) and effort variance (`estimateDays`/`actualDays` in the plan). Core 1.13.0 adds the `reported` KPI status: defect density, cost of quality and regression automation coverage need client figures. 33 of 37 KPIs are computed; accessibility violations wait on #28.

- Test design tags (#383): core 1.12.0 adds `@technique:<name>` (specification, structure and experience families) and `@risk:<id>` to the tag taxonomy (ADR 0009 amended). `npm run design` (`npx keystone design`) lists tests without running them and checks that cases in high-risk domains name a technique (DES-001), that each high-risk domain combines a specification- and an experience-based technique (DES-010), and that `@risk` tags match the plan and every risk scoring 12 or more has a case (STR-007). Risk coverage in `npm run kpis` now follows `@risk` tags, falling back to the domain. api-layers 1.1.0 tags generated L4 workflows `@technique:use-case`. The proving ground is tagged; its one open finding is that the owners domain has no experience-based case. Manual-only `must` rules drop to 10.

- Governance checks (#385): lint bans model SDK imports (Anthropic, OpenAI, Azure OpenAI, Google, Bedrock, Mistral, Cohere, Groq, Ollama, LangChain, LlamaIndex, Vercel AI) in core, modules, adapters, clients, scripts and the CLI, leaving AI to an opt-in adapter under `src/adapters/ai` (AIG-001); `scripts/governance-check.mjs` in verify fails any GitHub Actions workflow without top-level least-privilege permissions or with write-all (SEC-005). The monitor workflow template now declares `contents: read`. Manual-only `must` rules drop to 11.

- Rule audit (#392): `npm run ks -- rules audit --client <c> --release <v>` classifies every applicable `must` rule as evidenced (a release artefact passes; failing evidence wins), reviewed (`reviews.json`), by control (pipeline-enforced) or nonconformance, and writes an audit record with a sign-off block; `--strict` fails on nonconformances. See `docs/audit.md`.

- KPI calculator (#391): `npm run kpis` (`npx keystone kpis`) computes pass rate, flaky rate, feedback time, requirement coverage, risk coverage (risk scores of domains whose cases all passed), escaped and open defects by severity, defect detection percentage, phase containment, review effectiveness, rejection and reopen rates, defect age and the find/fix trend, from run results, history, `defects.json` and the profile plan; writes `reports/kpis.md` and `reports/kpis.json` beside the plan's targets. 18 of 37 catalogue KPIs are now built; delivery, operations, code-level and engagement KPIs follow in #396.

- Defect records (#384): `npm run defects` (`npx keystone defects`) checks `defects.json` or a mapped tracker export for one lifecycle with owners and reasons (DEF-006), separate severity and priority (DEF-007), and root cause, phases and a blameless review link for escaped high or critical defects (DEF-008); writes `reports/defects.md`, `--strict` fails on findings. Issue bundles add suggested severity, triage priority, phase found and a starter defect record. See `docs/defects.md`.

- Profile planning data (#381): `profile.json` takes an optional `plan` (lifecycle, QA operating model, approaches, risk register, entry criteria, exit criteria as KPI targets, ISO/IEC 25010:2023 decisions, platforms, roles, KPIs, estimation). `TEST-STRATEGY.md` renders it with a **Planning gaps** section per rule, and `ks init --strict` fails while a `must` rule's data is missing. 13 rules gain this check as automated enforcement; manual-only `must` rules drop from 18 to 15. The proving ground and the example profile carry complete plans.

- QA standards, agile delivery and KPI catalogue (#386, #390): core 1.11.0 adds profile facts `safety-critical`, `medical-device`, `payments` and `health-data`, an optional `measures` link on rules, and `loadKpis()` for `catalogue/kpis.json` (37 KPIs: book metrics such as DDP, defect density and find/fix trends, DORA keys, automation health, operations and cost), rendered to `docs/kpis.md`. 16 rules from IEEE 730 and 1012, ISO/IEC/IEEE 12207 and 29119, CMMI, IEC 62304 and FDA 21 CFR 11/820, ISO 26262, DO-178C, PCI DSS, HIPAA, the Agile Manifesto, Scrum, SAFe and continuous delivery; 18 book rules restated for agile, DevOps and agentic delivery (typed domain actions instead of keyword tables, independent oracles, ISO/IEC 25010:2023). Every KPI measures at least one rule, checked in verify.

- Rule base from the testing books (#380): 45 rules from Software Testing Foundations and Advanced Software Testing Vols 1–3 (principles, risk register, entry and exit criteria, static testing, oracles, coverage criteria, quality characteristics, defect lifecycle, estimation, residual-risk reporting, closure), with the books as sources. `docs/rules.md` shows automation coverage and an automation backlog; a test ratchet keeps manual-only `must` rules from growing.

- Library publishing (#33, #58): `@asirigunarathna/keystone-runtime` publishes to GitHub Packages on release tags (`publish-runtime.yml`, version must match the tag); generated client frameworks depend on it as `@keystone/runtime` through an npm alias and read the registry token from `KEYSTONE_PACKAGES_TOKEN` in `.npmrc`.

- `npx keystone <tool>` in `@keystone/runtime` (#365): gate, trends, flaky, failures, known-failures, import, matrix, ui, record, locators, pii, sut and mcp run inside client framework repositories (`scripts/lib/project.mjs` resolves either layout); MCP runs fall back to Playwright when `ks` is absent.

- Versioned client deliveries (#364, ADR 0015): `npm run ks -- delivery init | release | build | list` keeps each client's release candidates in `deliveries/<client>/` (profile, optional rule overrides, `delivery.json` with Keystone version, packs, decisions and profile digests, `CHANGELOG.md`), refuses non-increasing versions, tags `delivery/<client>/vX.Y.Z` locally (pushing stays the owner's call) and rebuilds any release into a client framework repository, reporting whether the decisions still match the record.

- Keystone as a library (#33, #363, ADR 0015): `npm run build:runtime [-- --pack]` builds `@keystone/runtime` (compiled JavaScript and type declarations, aliases rewritten, manifest with `./playwright` export, no TypeScript source); `defineKeystoneConfig()` is the Playwright configuration for the Keystone repo and client frameworks alike; core finds the client workspace in either layout (`clientRoot`, single-client projects, `PROJECT_ROOT` = working directory when installed). `ks init --repo <dir> [--runtime <spec>]` generates a client framework repository: the client workspace at its root, `package.json` depending on the library with Playwright pinned exactly, a one-line Playwright config and `@framework` mapped to the library. Proven end to end: a generated Acme repository installed the packed library and ran a journey green with its own summary.

- Tester platform (#362, ADR 0015): `npm run ks -- pack add <pack>` (recorded override with reason and owner, regeneration that never overwrites tester files or client-owned config, module merged), `ks case new` (a new case scaffold from a pack template) and `ks matrix` (finished cases vs open scaffolds per domain and test level in `reports/completion.md`).

- Rule engine (#361, ADR 0015): the generator records every setup decision (packs, tools, rules) with the want, fact, kept tool or override behind it in `keystone.decisions.json` (reproducible, no timestamps); `npm run ks -- rules explain --client <c>` prints them; clients tune rules and packs in `keystone.rules.json` with a reason and an owner, applied on regeneration and listed as deviations in the strategy; lenses and modules follow the selected packs.

- Test packs (#360, ADR 0015): `packs/*.json` and `packs/templates/` turn the generator's hard-coded scaffolds into reusable packs (web journeys, API L3, L0–L2 contract, L4 workflows, performance smoke, security baseline, lens and mobile-web configuration) selected from needs, wants, facts and kept tools; the test strategy lists each pack with its levels, types, scaffold count and rules.

- ADR 0015, client delivery: versioned client release candidates recorded in the Keystone repo, a client framework scaffold on the Keystone library, test packs from needs and wants, a rule engine with explained decisions and client overrides, and a tester platform with a completion matrix (#360–#365). Delivery diagram and branching guide updated.

- Delivery diagram (#79): `docs/diagrams/delivery.svg` (archgram, animated) from card to client repo, each edge backed by the workflow, hook or script that makes it; linked from the branching guide.

### Fixed

- Failure triage classifies lens, performance and security budget failures as product (it matched error codes the message does not contain).
- Demo render lens is report-only: budgets against a public site measure the internet, not the product, and made the gate flaky.

### Added

- Record to code (#107): `npm run record -- convert` turns a Playwright codegen recording into a screen definition (locator-strategy normalised; chained and CSS locators flagged, not kept), a generated ui object, a flow with one method per action and a test case with steps, expected results and `@req`/`@tc` tags. Demo: a recorded TodoMVC journey converted, passing and in the traceability matrix.

- Agent skills (#289): `skills/` ships Keystone practice for clients' coding agents — `keystone-author-case` and `keystone-triage-failure` — each with a trust level and deterministic evals (`node scripts/skills.mjs eval`, part of verify): cited commands, rules, files and public exports must exist, and the worked example must pass the real lint gates as client code. Shipped in exports.

- Synthetic monitors (#286): core 1.10.0 adds the `@monitor` suite tag, a `monitor` trigger selecting it and `isMonitorRun()`; in monitor runs the API client refuses writes and pages abort non-GET requests, so monitors never change production. `templates/ci/monitor.yml` runs them on a schedule with its cost stated. Demo: two read-only journeys run in monitor mode.

- ADR 0014 (#71): runner-neutral core with runner bridges (native reporter, results import, planned Cypress and WebdriverIO bridges) on one contract (`openRun`, `recordCase`, `finish`), with a capability matrix per runner.

- Usage budgets (#226): core 1.9.0 adds `sustainability.budgets` (run minutes, API calls per run, CI minutes per month); every summary ends with a usage line against them, warning at 80% and suggesting a local run at 100%. History records CI runs and API calls; the demo client carries a budget.

- Capability catalogue (#63): `docs/catalogue.md` generated from the capability catalogue and every module's and adapter's own descriptor (name, version, status, description, how to select it); `npm run verify` fails when it is stale.

- Stateful API workflows (#281): `defineApiWorkflows` generates L4 create chains from OpenAPI path parameters with contract checks, read-back and reverse cleanup; reference data from list endpoints; unique sample values now respect field patterns; per-spec `allowWrites`. Proving ground: PetClinic `addOwner → addPetToOwner → addVisitToOwner` generated and passing, no data left behind.

- Release gate (#276): `npm run gate` gives GO, CONDITIONAL (risks to accept: flaky cases or rate, open known defects, amber findings, healed locators, partial coverage) or NO-GO (failed cases, failing requirements, high security findings, interrupted run) in `reports/gate.md`; NO-GO exits 1. The CI proving-ground job runs it, so a no-go blocks promotion, and adds the verdict to the job summary.

- Run trends (#61): `npm run trends` turns `reports/history.jsonl` (now with run duration) into `reports/trends.md`: green runs, case pass and flaky rates, duration change, last runs and the most unstable cases. CI carries the history between runs in the Actions cache and adds the trends to the job summary.

- CI and notifier adapters (#31, #30): CI context for Azure DevOps, GitLab CI and Jenkins; Slack and Teams notifiers (webhooks from secrets, failures only by default, Adaptive Card for Teams); pipeline templates for GitLab, Azure Pipelines and Jenkins running the shared gates only. The generator selects the CI adapter and template from the profile; the export places the pipeline at the client repo root.

- Failure triage (#277, #278): core 1.8.0 adds `classifyFailure` (environment, data, test, product, flaky, unknown by ordered rules) and a failure knowledge base (`failure-kb.json`, `knownFix` with similarity confidence); the summary shows `cause:` and `known fix (n% match)` per failure; `npm run failures -- learn|list` records fixes with redacted error text.

- Issue bundles (#29): reporter adapter `issue-bundle` writes one ready-to-file defect bundle per failed case to `reports/issues/` (fingerprint, requirement and case ids, failing step with expected vs actual, bounded error, evidence paths, reproduce command, ready known-failures entry) plus an index; capped by `maxBundles`. Enabled on the proving ground.

- Results import (#199): `npm run import:results -- junit|k6|zap <file>` converts other tools' results (Cypress, Selenium, JMeter, Newman, pytest via JUnit; k6 summaries; ZAP reports) into results-model suites under `reports/imported/` and merges counts and failures into the run summary. Shipped in client exports; the generated strategy points kept tools to it.

- Mobile web (#53, #27): ADR 0013 selects Playwright device emulation for mobile web and Appium 2 + WebdriverIO for native and hybrid (scored against Maestro, Detox, Espresso/XCUITest). New experimental `mobile` module adds one project per device profile running the client's web journeys filtered by tag; catalogue gains `mobile-web` (built); the generator configures it when wanted. Demo smoke journeys run on Pixel 7 and iPhone 15 emulation. Native support waits for a device runtime choice.

## [0.5.0] — 2026-10-09

Non-functional (M3). Core API 1.7.0, web module 1.4.0.

### Added

- UI objects from screen definitions, scans and healing (#258, #110, #111): web module 1.4.0 adds screen definitions (`*.screen.json`), `screenElement`/`readyElement`, `checkScreen`, `scanScreen`, `diffScans` and `uiImpact`; `npm run ui -- gen|scan|heal` generates objects with hand-written wrappers (generation gap), records and diffs live baselines with impacted code and tests (`reports/ui-scan.md`), and applies healing proposals. Generated objects heal a broken primary through a unique fallback at page-ready, marked amber with a proposal in `reports/heal-proposals.json`. `BasePage.readyIndicator` is now an abstract accessor (fields still implement it). Demo `TodoPage` and proving-ground Juice Shop home are generated.

- Security baseline (#45): experimental `security` module runs an OWASP ZAP baseline (pinned `zaproxy/zap-stable:2.17.0`, passive only) as a case via `security.baseline({ url, failOn })`; findings at or above `failOn` (default high) fail with remediation, lower ones are amber, counts per risk are metrics; accepted risks need reason, reviewer and expiry. Serial `security` project; summary line per baseline; generator scaffolds one baseline per web front end. Proving ground: Juice Shop 0 high, 2 medium, 5 low.

- Performance (#52, #24): ADR 0012 selects k6 (scored against Artillery, Gatling, Locust, JMeter). New experimental `perf` module: `perf.run(script, { profile, budgets })` runs `clients/<client>/perf/<script>.js` with a local k6 or the pinned `grafana/k6:2.3.0` image, records p95, p99, error rate and throughput as metrics with budgets, fails over budget or on script thresholds, and adds a performance line to the summary. Load cases run in a serial `perf` project. The generator scaffolds a k6 starter and a load case per API domain when performance is wanted and the client is not keeping its own load tool; a kept tool (for example JMeter) gets no Keystone module and is marked "client's tool; results via import (#199)" in the strategy. Proving ground: owners and vets under smoke load (p95 55 ms, 0 errors).

- Network control (#112): web module 1.3.0 adds the `network` fixture: `mock` (json, status, latency), `fail` (connection errors) and `har` (replay from `clients/<client>/network/<name>.har`, record with `KEYSTONE_HAR_UPDATE=1`, missing recording is an error, unmatched requests aborted); recordings are scrubbed of cookies and auth headers on write. Proving ground: Juice Shop search with a mocked service and with replayed traffic.

- Data module (#43, experimental): `defineFactory` builds typed, run-unique synthetic data with overrides and refuses real-looking emails (DAT-001); `TEST_VALUES` holds policy-approved values; the `cleanup` fixture runs undo steps after each test in reverse order and reports failures as amber. The generator adds `data` to every framework. Proving-ground owners use it; a new update journey found PetClinic answering 204 where its spec documents 200.

- Visual lens (#44): module `visual` compares each page at page-ready with its reviewed baseline in the client workspace (per platform and project); pixel diff with threshold and `maxDiffPixelRatio`, masks, expected/actual/diff attachments; missing baselines are created as amber; `KEYSTONE_VISUAL_UPDATE=1` refreshes after a reviewed change. No ESM-only dependencies (Node 20 safe).

- Lenses (#74): core 1.7.0 adds the lens contract (`registerLens`, `enabledLenses`, `lenses` config with `enforce` and `options`, `KEYSTONE_LENSES` for ad hoc report-mode runs); `openPage` runs enabled lenses on every page a journey opens; the summary shows one line per lens. New experimental modules: `render` (TTFB, FCP, LCP, CLS metrics with budgets, #26), `a11y` (axe-core WCAG A/AA, #28), `responsive` (viewport matrix, horizontal scroll and off-screen controls, #25). The generator turns wanted lens capabilities into lenses in report mode; the demo journey reports functional, render, a11y and responsive results from one spec.

## [0.4.0] — 2026-10-09

API depth and agents (M2). Core API 1.6.0, results model 1.1.0.

### Added

- Board CLI keeps the plan in step (#205): a card created under a workstream adds its branch row to the delivery ticket and blocks it and its milestone's release ticket.

- README and architecture show what is built vs planned and the target (tool-flexible) vs current (Playwright) implementation (#209); work policy and AGENTS.md add end-of-session card reconciliation and allow XS/S cards without tech tasks (#213).

- Engagement kit (#76, #62, #57): `docs/engagement/assessment.md` (scored dimensions, testability score, decisions → profile), `docs/engagement/onboarding.md` (13 steps, rule-linked), `docs/glossary.md` and `docs/contributing.md` (shipped in exports), `docs/engagement/delivery-terms.md` and `templates/LICENSE-keystone.txt` (counsel-review template); every export now carries `LICENSE` and `NOTICE`.

- MCP server for agents (#23): `npm run mcp` (stdio) with read-only tools `keystone_summary`, `keystone_failures`, `keystone_traceability`, `keystone_list_tests`, and `keystone_run` disabled unless `KEYSTONE_MCP_ALLOW_RUN=true` (ADR 0011); bounded responses; `docs/agents.md` with the registration snippet; shipped in client exports.

- Traceability (#103, #104, #106): results model 1.1.0 records `testCaseId` and `requirements` per case (from `@tc`/`@req`) and `expected`/`actual` per step; `step(title, expected, body)` exported from `@framework`; the summary lists failing requirements and writes `reports/traceability.md`; a failure names its failing step with expected vs actual and a ready replay command.

- Generated API clients (#255): `npm run api:client` turns an OpenAPI spec into typed zod schemas and one function per operation on the api client (`<domain>.generated.ts`) plus an L3 scaffold per operation with its `@op` tag. Proving-ground owners tests now use the generated PetClinic client; the hand-written schema is gone. Surfaced a PetClinic spec defect (delete documents 200, server answers 204).

- Contract-change impact (#75): `@op:<operationId>` tag (ADR 0009 amended, additive); `npm run api:impact` diffs two OpenAPI versions (operations, parameters, required fields, response codes and fields) into breaking vs additive changes mapped to the tests that declare each operation; `npm run api:preflight` fails fast on stale operation keys. Proving-ground PetClinic tests declare their operations.

- Core 1.6.0: known-failures registry (`clients/<client>/known-failures.json`: case, envs, bug, reason, reviewer, expiry) applied to every client test by `@framework` — registered cases run as expected failures, so a fixed defect turns red with a clear message; the summary lists known failures; `npm run known-failures -- --client <name>` writes disabled candidates from run history. Proving ground enables Petstore L2 with its two upstream defects registered; `docs/known-failures.md`.

- Module `api-layers` 1.0.0 (experimental): `defineApiLayers(test, { name })` declares L0 stability, L1 coverage and L2 contract cases for every OpenAPI operation at run time — spec cached by hash under `.cache/openapi/`, deterministic request samples with per-run unique fields, method-aware classification (writes only with `allowWrites`), Ajv contract checks (red: 5xx, undocumented status, schema drift, non-JSON bodies declared as JSON; amber: spec gaps), L0 stability modes (auto/discovery/guard/sweep). Run summary shows results per API layer and amber findings. Proving ground runs Petstore L0–L1; `docs/api-layers.md`.

- Module `auth-session` 1.0.0 (experimental): sign in once per role and reuse the stored session (`signedIn('<role>')` gives a fresh, isolated page); roles register their login in `shared/fixtures`; credentials from `AUTH_<ROLE>_USERNAME`/`_PASSWORD` through the secrets providers; sessions cached under `.auth/` for `maxAgeMinutes`. Proving ground signs in to Juice Shop as admin; `Page` and `Locator` types exported from `@framework`.

- Run history and flaky detector: the summary reporter appends failed and flaky cases per run to `reports/history.jsonl` (capped at 200 runs); `npm run flaky` lists cases that passed only on retry in at least `--min` of the last `--runs` runs and can open quarantine cards (`--cards`).

- Locator strategy (#108): lint keeps locators in ui objects only and rejects XPath and positional CSS; module `web` 1.2.0 with `modules.web.testIdAttribute` applied to every browser project; `docs/locator-strategy.md` with the test-id contract for developers; `npm run locators:report` ranks locators STABLE/FRAGILE/GAP for front-end teams.

- Test data policy (`docs/test-data-policy.md`) and `npm run pii:check` in `verify`: emails outside reserved test domains, Luhn-valid card numbers and IBANs are rejected in clients, tests, compose and catalogue (line opt-out `pii-allow: <reason>` after review); both ship in client exports.

- Test-quality guard (eslint-plugin-playwright + tautology rule) on client and framework tests: no hollow, tautological, focused, skipped, conditional or clock-waiting tests; missing awaits and non-web-first assertions fail lint (TQA-001, TQA-002, AUT-004).

- Proving ground (`clients/proving-ground`, generated from its profile): Juice Shop search journeys and PetClinic owners/vets API tests (contract, create-read-delete with own data, negative) against the compose systems under test; runs natively or in the container on the SUT network; CI job at shared gates only (PRs into stage, stage/main pushes, nightly).

- Profile-driven framework generator: `npm run ks -- init --profile <file>` turns a client profile (facts, systems, domains with risk, wanted capabilities, constraints, environments, cadence) into `clients/<name>/` — domain structure with scaffolds, `client.config.ts`, `keystone.json` and a generated `TEST-STRATEGY.md` (applicable rules, test matrix, tools with reasons, gaps). Capability catalogue as data in `catalogue/capabilities.json`; deterministic and idempotent.

- Domain-based client structure: `shared/{fixtures,ui}` and `domains/<domain>/{ui,flows,api,data,tests/web,tests/api}` in the template and the demo client; lint enforces `tests → flows → ui | api` inside clients; projects find specs by `tests/web` and `tests/api` anywhere in the client (older `tests/{web,api}` layout still works).

- Core 1.5.0: QA/QE rule base — `rules/<area>.json` (84 rules in 16 areas, strategy to AI governance) validated by `ruleSchema`/`loadRules`, selected per client by `rulesFor(profile facts)`; `docs/rules.md` generated by `npm run rules:doc` and checked in `verify`. The rule base stays in the IP repo; exports carry only the rules a client's strategy applies.

- ADR 0011: deterministic by default; AI only as a supervised, budgeted, logged client opt-in behind adapters; principle added to `AGENTS.md` and the test architecture.

- Module `api` 1.1.0, now the same reference pattern as `web`: module-owned `modules.api` options (`requestBudgetMs`, `captureOnFailure`, `maxCapturedExchanges`, `redactHeaders`), `apiConfig` fixture, an `api.request:<METHOD> <path>` metric per request with its budget, and the last exchanges attached to failed tests with secret headers redacted and bodies bounded; offline self-tests under `tests/modules/api`. Error codes `API_NOT_CONFIGURED` (unchanged), `API_INVALID_OPTIONS`.

- `npm run ks -- run`: one command for any client, environment, trigger or suite on the local, container or cloud target (cloud dispatches CI and polls over REST); shipped in client exports.

- Core 1.4.0: run policy (`RUN_TRIGGERS`, `RUN_TARGETS`, `DEFAULT_RUN_POLICY`, `resolveRunPolicy`, `runPolicy` in client config, error `RUN_TRIGGER_UNKNOWN`): per trigger, which tags run and on which target. `npm run test:trigger -- <trigger> [--container]`; CI and the pre-push gate select cases through it; `test:sanity`, `test:regression`, `test:e2e`.

- Runtime setup checklist and troubleshooting in `docs/execution.md` (OrbStack onboarding, VM sizing, Docker Desktop remnants, amd64 images under Rosetta, memory caps, disk hygiene, Podman alternative).

- Client exports run locally first: runner image, `sut` and `container` scripts, pre-push gate, `compose/sut.example.yaml` and the execution guide ship with every export; the generated README leads with local runs.

- Nightly full CI suite on the default branch.

- Pre-push gate (`.githooks/pre-push`): format, lint, typecheck and affected tests locally before any push; deliberate override with `KEYSTONE_SKIP_PREPUSH="<reason>"`.

- Runner image (`Containerfile`, Chromium headless shell, tagged by lockfile hash) and `npm run test:container [-- --fresh]`: warm runs reuse the image and node_modules volume, `--fresh` rebuilds without cache; joins the systems-under-test network when it is up.

- ADR 0010 and `docs/execution.md`: local-first execution (local, container, cloud targets), OrbStack as the macOS default with any Docker-compatible runtime, warm and cold cache modes, and the binding rule that heavy and repeated runs stay local while GitHub Actions runs only shared gates.
- `compose/proving-ground.yaml` (Petstore 1.0.28, PetClinic REST 4.0.2, Juice Shop v20.2.0, pinned, memory-capped) and `npm run sut:up | sut:status | sut:down` with readiness checks and `--fresh` for cold starts; any Docker-compatible runtime (`CONTAINER_CLI`).
- ADR 0008: systems under test for the proving ground (Petstore v3, PetClinic REST, Juice Shop), chosen from a CI spike with measured start-up, capabilities, reset and footprint.
- Core 1.3.0: tag taxonomy (`SUITE_TAGS`, `TAG_PREFIXES`, `tagProblems`, `assertValidTags`, error `TAG_INVALID`) per ADR 0009; `@framework`'s `test` guards every client case's tags before it runs.
- `format:check` (Prettier) in `npm run verify` and CI: unformatted files fail the build.
- Technology catalogue in `docs/test-architecture.md`: default tool and alternatives per test type and level, with selection criteria recorded per engagement.
- `docs/work-policy.md`: workstream → card → tech task hierarchy, delivery tickets, release tickets, Definition of Ready and Done.
- `docs/test-architecture.md`: test portfolio, suites from one set of cases, traceability, domain-based client structure, reliable UI automation practices.
- Board CLI: `--parent`, `--priority`, `--size`, `--blocked-by`, `--tech`; priority and size field IDs in `.github/board.json`.
- Board automation (`board-sync` workflow, `scripts/board-sync.mjs`): issue, branch, commit and PR events move card status and fill Summary, Track and type; daily drift repair; live roadmap on the board readme.
- Work tracking: `scripts/board.mjs` (`npm run board -- card|status`, `npm run roadmap`), generated `docs/roadmap.md`, `.github/board.json`, work-item issue template, `pr-card` check requiring PRs to reference a card.
- `AGENTS.md`: session-start and work-tracking rules (card per work item, status on the board, proposed cards).

### Fixed

- Framework self-tests run under every run-policy trigger; the tag filter applies to client cases only.

### Changed

- `sut` scripts read the compose file from `SUT_COMPOSE`, `compose/sut.yaml` or `compose/proving-ground.yaml`, and readiness probes from its `x-keystone-probes`.
- CI runs only the shared gates: cheap checks on PRs, full suites on `stage`, `main` and client `*-stage`/`*-main`, and nightly; pushes to `dev` no longer run CI; the export check runs on PRs only when `src`, `scripts`, `tests/core` or packages change.
- Board-sync event runs touch only the cards they name; the roadmap readme is rebuilt every six hours and on demand, drift repair daily (GraphQL quota is shared with the owner).
- `docs/roadmap.md` is generated locally (git-ignored) instead of committed; the shared view is the board readme.
- Board code split into `scripts/lib/board.mjs` (shared), `scripts/board.mjs` (CLI) and `scripts/board-sync.mjs` (Actions).
- Client exports ship only the `ci` workflow and drop the board scripts.

## [0.3.0] — 2026-10-08

### Added

- Core 1.2.0: results model (run, suite, case, step, metrics, artifacts) with `RESULTS_SCHEMA_VERSION` 1.0.0 and `attachMetric`.
- Core 1.2.0: adapter API — ports `reporter`, `notifier`, `secrets`, `ci`, `artifact-store`, `agent`; `defineAdapter`, `useAdapter`, `resolveAdapters`, `resolveSecrets`; `adapters` section in client config.
- Core 1.2.0: run lifecycle (`createRun`, `openRun`) with adapter failure isolation as diagnostics.
- Playwright bridge reporter feeding the run lifecycle; project metadata names the module per project.
- Adapters `json-results` (reporter) and `github-actions` (ci), both experimental.
- ADR 0006 (core contracts).
- Module `web` 1.1.0, the reference module pattern: `modules.web` options owned by the module (`pageReadyBudgetMs`, `captureDomOnFailure`), `webConfig` fixture, `web.page-ready` metric from `openPage`, DOM captured as a `dom` artifact on failure, `webProjects()` contributing per-browser projects. New error codes `WEB_NOT_CONFIGURED`, `WEB_INVALID_OPTIONS`.
- Core 1.2.0: module compatibility. Descriptors may declare `coreApi` (semver range of `CORE_API_VERSION`); registration fails with `MODULE_INCOMPATIBLE` outside it. Clients can pin a module range with `modules.<name>.version`; `useModule` fails with `MODULE_VERSION_MISMATCH` outside it.
- Modules declare `coreApi`: `web` `^1.2.0` (uses `attachMetric`), `api` `^1.0.0`.
- ADR 0007 (module compatibility and version pinning).

### Changed

- Module lifecycle rules extracted to a shared `LifecycleDescriptor`; module API unchanged.
- `playwright.config.ts` takes web projects from the web module; the runner bridge maps `dom` attachments to the `dom` artifact kind.

### Fixed

- Core self-tests no longer assume the IP repo layout, so client exports pass their own `verify`; the registry test loads module folders itself instead of relying on test order.
- CI exports a web-only client and runs its typecheck and self-tests.

## [0.2.0] — 2026-10-08

### Added

- Core 1.1.0: optional `sustainability` settings (lean defaults: early stop, 1 CI retry, failure-only trace/screenshot, no video, `@quarantine` exclusion, agent summary limits). Backward compatible.
- Core: `CLIENT` defaults to the only client folder when exactly one exists (exported client repos).
- Adapter `reporters/agent-summary`: compact `reports/summary.{md,json}` for agents, notifiers and CI step summaries.
- Client module selection (`clients/<name>/keystone.json`) and `client:export` for pruned, standalone client deliveries with `keystone.lock.json`.
- `test:changed` script; CI on `dev`/`stage`/`main` and `<client>-*` branches with concurrency cancel, docs-only skip, changed-only PRs, browser cache, failure-only report upload.
- `AGENTS.md` (vendor-neutral contributor and agent rules), commit-msg attribution guard, Dependabot (monthly, grouped), CODEOWNERS, PR template.
- Docs: branching and delivery, sustainability, ADR 0004 (ports and adapters), ADR 0005 (sustainability and client delivery).

## [0.1.0] — 2026-10-07

### Added

- Core: layered config (zod-validated), module registry with lifecycle, logger, `FrameworkError`.
- Module `web` 1.0.0: `BasePage`, `BaseComponent`, `openPage` fixture.
- Module `api` 1.0.0: `ApiClient` with schema contracts, status guards, timings; auth strategies.
- Client template + `new:client` scaffolder; `demo` reference client.
- CI workflow, HTML/JUnit reporting, architecture docs and ADRs.
