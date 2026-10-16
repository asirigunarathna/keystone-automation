# 4 · Product journey

How a client moves from first contact to assured quality, what Keystone automates at each step, and how the owner grows the product. Requirement ids refer to the [SRS](srs.md).

![Client journey](../../../docs/product/diagrams/journey.svg)

## Client journey

| #   | Stage                   | The client                                                                                                                       | Keystone                                                                                                                       | Command or artefact                                    | SRS            |
| --- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | -------------- |
| 1   | **Discover**            | Sees the offerings and the assessment                                                                                            | Portfolio and edition sheet                                                                                                    | [portfolio](portfolio.md)                              | —              |
| 2   | **Assess**              | Grants read-only access to tracker, repositories, CI and cloud; gets a plain report: where we are, where we should be, the route | Scans tickets, code, existing tools and tests, pipelines, infrastructure; scores; finds missing integrations; prices the route | `npx keystone assess` → `assessment.md / .html / .pdf` | ASM-1..6       |
| 3   | **Configure**           | Answers a guided CLI pre-filled from the assessment: products, environments, domains and risks, QA branches, tools per branch    | Builds and validates the profile; keeps the tools found; shows plan, edition and gaps                                          | `npm run ks -- client new` → `profile.json`            | GEN-2          |
| 4   | **Generate**            | Receives their own repository keystone-<client>                                                                                  | Generates domains, packs, tool bridges, CI, secrets, trackers, handover kit; passes gates and SonarQube on first push          | `npm run ks -- delivery build`                         | GEN-1, 3, 4, 5 |
| 5   | **Licence and deliver** | Gets the library through their package access and a licence for the contract term                                                | Signs the licence; records and tags the delivery                                                                               | `npm run licence -- issue`, `delivery release`         | DEL-1..3, 5    |
| 6   | **Adopt**               | Testers finish packs with the CLI and their own agents; drafts reviewed                                                          | Onboarding, agents, scaffolds, design check                                                                                    | `npx keystone agents init`, `ONBOARDING.md`            | OPS-3          |
| 7   | **Operate**             | Every change and deployment is checked; results land in their CI, chat, test management and tracker                              | Run policy, gates, KPIs, defect bundles, traceability both ways                                                                | CI templates, `npx keystone gate`, `kpis`, `defects`   | ENG, TRC, OPS  |
| 8   | **Evolve**              | Sees when they fall behind; upgrades in one step; re-assesses quarterly                                                          | Upgrade notes, a delivery per upgrade, assessment trend                                                                        | `delivery release`, `assess` again                     | DEL-4, ASM-5   |
| 9   | **Renew**               | Licence warns 30 days ahead, 14 days grace                                                                                       | Renewal at contract date                                                                                                       | licence runbook                                        | DEL-2          |

## Owner loop

1. A need appears (client, market, battleground finding) → a card citing an SRS id, in a milestone.
2. Built in Keystone with tests; reviewed; merged to `dev`.
3. Proven on acme-forge in keystone-acme on the dev build; real defects filed and traced (BTG-2).
4. Released dev → stage → main through the gate; Acme delivery recorded.
5. When the thinking changes, this product set changes first (a new version of the book); cards follow it.
