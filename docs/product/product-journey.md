# Keystone — product journey

How a client moves from first contact to assured quality, what Keystone automates at each step, and how the owner operates it. Requirement ids refer to [srs.md](srs.md).

## Client journey

| #   | Stage                   | Client experience                                                                                                                                            | Keystone does                                                                                                              | Command / artefact                                     | Requirements   |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | -------------- |
| 1   | **Discover**            | Sees the editions and the free assessment trial                                                                                                              | Portfolio and edition sheet                                                                                                | [portfolio.md](portfolio.md)                           | —              |
| 2   | **Assess**              | Connects read-only access to tracker, repos, CI and cloud; gets a plain report: where we are, where we should be, how to get there                           | Scans tickets, code, tests, pipelines, infrastructure; scores the dimensions; finds missing integrations; prices the route | `npx keystone assess` → `assessment.md / .html / .pdf` | ASM-1..6       |
| 3   | **Configure**           | Answers a guided CLI, pre-filled from the assessment: products, environments, domains and risks, QA branches by need, tools per category (open source first) | Builds and validates the profile; shows the plan, editions and gaps                                                        | `npm run ks -- client new` → `profile.json`            | GEN-2          |
| 4   | **Generate**            | Receives their own repository: keystone-<client>                                                                                                             | Generates domains, packs, CI, secrets, trackers, handover kit; passes gates and SonarQube on first push                    | `npm run ks -- delivery build`                         | GEN-1, 3, 4, 5 |
| 5   | **Licence and deliver** | Gets the library through their package access and a licence for the contract term                                                                            | Signs the licence; records and tags the delivery                                                                           | `npm run licence -- issue`, `delivery release`         | DEL-1..3, 5    |
| 6   | **Adopt**               | Testers finish packs with the CLI and their own agents; drafts reviewed                                                                                      | Onboarding, agents, scaffolds, design check                                                                                | `npx keystone agents init`, `ONBOARDING.md`            | OPS-3          |
| 7   | **Operate**             | Every change and deployment is checked; results in their CI, chat, test management and tracker                                                               | Run policy, gates, KPIs, defect bundles, traceability both ways                                                            | CI templates, `npx keystone gate`, `kpis`, `defects`   | ENG, TRC, OPS  |
| 8   | **Evolve**              | Sees when they fall behind; upgrades in one step; re-assesses quarterly                                                                                      | Upgrade notes, delivery per upgrade, assessment trend                                                                      | `delivery release`, `assess` again                     | DEL-4, ASM-5   |
| 9   | **Renew**               | Licence warns 30 days ahead, 14 days grace                                                                                                                   | Renewal at contract date                                                                                                   | licence runbook                                        | DEL-2          |

## Owner loop (how Keystone grows)

1. A need appears (client, market, battleground finding) → a card citing an SRS id, in a milestone.
2. Built in Keystone with tests; reviewed; merged to `dev`.
3. Proven on acme-forge in keystone-acme on the dev build; real defects filed and traced (BTG-2).
4. Released through dev → stage → main with the gate; Acme delivery recorded.
5. This product set is updated when the thinking changes; cards follow it.

## Acme battleground map

| Name                               | What it is                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------- |
| Acme                               | Keystone's test client (fictional organisation)                             |
| keystone-acme                      | Acme's generated framework (GitHub, private)                                |
| acme-forge                         | Acme's product portfolio                                                    |
| forge-shop-web                     | Customer web shop (OWASP Juice Shop)                                        |
| forge-orders-api                   | Order API (Swagger Petstore)                                                |
| forge-web, forge-api, forge-mobile | Forge, Acme's code-hosting service (Gitea), with its PostgreSQL and Mailpit |
| forge-shop-mobile                  | Shop mobile app (open-source demo app on a local emulator) — planned, BTG-3 |
