# Onboarding — {{CLIENT}} test automation

For anyone joining the {{CLIENT}} test team. Work through it in order; each step ends with something you can run or read.

## Day one: run it and read it

| #   | Do                                                                                                                                                      | Command or file                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1   | Install, then commit the `package-lock.json` the first install creates, so every later run is pinned                                                    | `npm ci && npx playwright install chromium`                                                                                  |
| 2   | Sign in to the team's password manager ({{SECRETS}}); test secrets come from it, never from files                                                       | `SECRETS.md`                                                                                                                 |
| 3   | Start the systems under test locally, if the strategy lists them (declare them in `compose/sut.yaml` with `x-keystone-probes`; CI starts the same file) | `npx keystone sut up` (then `npx keystone sut status`)                                                                       |
| 4   | Run one case                                                                                                                                            | `npx playwright test -g "<case title>"`                                                                                      |
| 5   | Read the result the way the team does                                                                                                                   | `reports/summary.md` first; open the HTML report (`npm run report`) or a trace only for a failure the summary cannot explain |
| 6   | Read why the suite looks the way it does                                                                                                                | `TEST-STRATEGY.md`: risks, entry and exit criteria, quality characteristics, KPIs, applicable rules                          |

## Week one: add a case

1. Pick a test condition from the strategy's risk register or a story's acceptance examples.
2. For API cases, generate the typed client once per spec: `npx keystone api-client --spec <openapi url or file> --client {{CLIENT}} --domain <domain>` (calls and schemas come from the spec, so tests carry only business rules).
3. Put each part in its layer: locators in `domains/<domain>/ui/`, business actions in `flows/`, API clients in `api/`, data factories in `data/`, the case in `tests/web|api/`.
4. Tag it (see [CONTRIBUTING.md](CONTRIBUTING.md)): suite, domain, requirement and, in high-risk domains, the design technique and the risk it mitigates.
5. Finish a generated scaffold the same way: rename `.scaffold.ts` to `.spec.ts` only once its flow and assertion are real.
6. Run locally, then `npm run verify` before you push.
7. Once every high-risk domain has its cases, set the repository variable `KEYSTONE_DESIGN_STRICT=true` so CI fails on any new design finding.

## The quality loop

| When             | Command                                                                     | What it tells you                                                          |
| ---------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Every change     | `npx keystone design --client {{CLIENT}}`                                   | High-risk domains name and combine techniques; risks are traced to cases   |
| Every run        | `reports/summary.md`, `npx keystone failures`                               | Failures with their likely cause and known fixes                           |
| Weekly           | `npx keystone trends`, `npx keystone flaky`                                 | Pass and flaky rates, duration, unstable cases                             |
| Triage           | `npx keystone defects --client {{CLIENT}}`                                  | Defect records follow one lifecycle with severity, priority and root cause |
| Release          | `npx keystone gate`, `npx keystone kpis --client {{CLIENT}}`                | GO, CONDITIONAL or NO-GO with evidence; KPIs beside their targets          |
| Every deployment | `npx keystone deploy --client {{CLIENT}} --env production --status success` | Feeds the delivery KPIs (DORA)                                             |

## Upgrades

The library runs with your licence, `keystone.licence`, issued by Keystone and committed in this repository; `npx keystone licence` shows its client, state and expiry. Every run warns 30 days before it expires; ask your Keystone contact to renew.

Keystone ships as `@keystone/runtime`. Raise it in `package.json` when a new version is released, run `npm run verify`, and read the library changelog for anything to adopt.

Words you will meet are in [GLOSSARY.md](GLOSSARY.md).
