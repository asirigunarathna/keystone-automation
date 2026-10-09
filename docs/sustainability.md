# Sustainability

Keystone treats waste as a defect: compute, storage, network and AI tokens spent without changing a decision. The controls below ship with the framework, so every client export inherits them.

## Where waste comes from and what removes it

| Waste                                                                           | Control (embedded)                                                                                                                                                                              | Where                                           |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Agents reading HTML/JUnit/traces                                                | Compact `reports/summary.md` / `summary.json`: counts + first N failures, truncated errors                                                                                                      | `src/adapters/reporters/agent-summary.ts`       |
| Agents reading the whole repo                                                   | `AGENTS.md` read-narrowly rules; tool-level deny on heavy paths                                                                                                                                 | `AGENTS.md`, `.claude/settings.json`            |
| Re-running everything on every change                                           | `test:changed` (only specs affected by the diff); PRs run changed specs only                                                                                                                    | `package.json`, CI                              |
| Superseded CI runs                                                              | `concurrency: cancel-in-progress`                                                                                                                                                               | CI                                              |
| CI on every push to dev                                                         | Pushes to `dev` are already-checked merges: no CI; full suites on `stage`, `main` and nightly only (ADR 0010)                                                                                   | CI                                              |
| CI on docs-only changes                                                         | `paths-ignore` for `**/*.md`, `docs/**`                                                                                                                                                         | CI                                              |
| Long red runs                                                                   | `maxFailures` (default 10) stops a broken build early                                                                                                                                           | `sustainability.maxFailures`                    |
| Retry storms                                                                    | 1 retry in CI, 0 locally                                                                                                                                                                        | `sustainability.retries`                        |
| Video and trace bloat                                                           | Trace + screenshot on failure only; video off (the trace already holds it)                                                                                                                      | `sustainability.artifacts`, `.video`            |
| Artifact storage                                                                | Upload reports only on failure; 7-day retention; summary kept 30 days                                                                                                                           | CI                                              |
| Flaky cases going unnoticed                                                     | Run history (`reports/history.jsonl`, failed and flaky cases only, last 200 runs) and `npm run flaky` (pass-on-retry in at least 2 of the last N runs; `--cards` opens quarantine cards)        | `scripts/flaky.mjs`                             |
| Flaky noise                                                                     | `@quarantine` excluded from gates, fixed or deleted within two weeks                                                                                                                            | `sustainability.skipQuarantined`                |
| Dependency churn                                                                | Monthly grouped Dependabot updates                                                                                                                                                              | `.github/dependabot.yml`                        |
| Browser downloads                                                               | Chromium only by default; cache Playwright browsers in CI                                                                                                                                       | `BROWSERS`, CI                                  |
| Shipping unused capability                                                      | Client frameworks load only the modules their configuration and `keystone.json` select                                                                                                          | `src/runner/config.ts`, `keystone.json`         |
| GitHub API quota (5,000 GraphQL points per hour, shared with the owner's tools) | Board-sync events touch only the cards they name; the roadmap readme is rebuilt every six hours, drift repair daily; agents poll CI over REST at 30 s or slower, never `gh pr checks` in a loop | `.github/workflows/board-sync.yml`, `AGENTS.md` |

## Configuring per client

All controls are in `sustainability` in `clients/<name>/client.config.ts` and can differ per environment:

```ts
defaults: {
  sustainability: { maxFailures: 5, artifacts: 'on-failure', video: false, agentSummary: { maxFailures: 5 } },
},
environments: {
  prod: { sustainability: { retries: 0 } },
},
```

## Rules for agent integrations

Any agent wired into a client's ecosystem (MCP server, CI bot, chat assistant) must:

1. Take results from `summary.json`, never raw reports.
2. Fetch a trace, screenshot or log only for a specific failure, and only on request.
3. Be read-only by default; runs against shared or production environments need explicit client config.
4. Never loop: one triage pass per failure per run.

## Usage budgets

Set `sustainability.budgets` per client (`runMinutes`, `apiCallsPerRun`, `ciMinutesPerMonth`). Every `summary.md` ends with `Usage: run 2 min of 10 min (20%) · API calls 34 of 500 (7%) · CI this month 37 min of 2000 min (2%)`; at 80% it warns, at 100% it points to the local container target. CI minutes are summed from `reports/history.jsonl`, which CI carries between runs.
