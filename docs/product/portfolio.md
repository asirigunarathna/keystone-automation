# Keystone — commercial product portfolio

What the owner sells, built from one library. Every offering is the same protected Keystone library and generator configured differently; nothing is forked per client. Prices are the owner's decision (open item OD-1 in [plan.md](plan.md)); this page fixes the shape.

## Offerings

| Offering                      | What the client gets                                                                                                                                | How it is delivered                                                       | Commercial model (proposed)                                        |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Keystone Assess**           | A scan of their tickets, code, pipelines, cloud and integrations; a report: where they are, where they should be, the route, the risks and the cost | `npx keystone assess` in a trial framework, report in Markdown, HTML, PDF | Fixed fee per assessment; credited to a Framework licence          |
| **Keystone Framework**        | Their own generated test framework (keystone-<client>) on the licensed library: domains, packs, CI, reporting, KPIs, gates, handover kit            | Guided CLI → generated repo → versioned deliveries (ADR 0015)             | Annual licence per client, term = contract (≤ 12 months, ADR 0016) |
| **Editions** of the Framework | Essentials · Professional · Regulated (below)                                                                                                       | Same library; edition selects packs, modules and rule sets                | Tiered licence                                                     |
| **Keystone Enablement**       | Onboarding, training on their framework, first packs completed with their testers                                                                   | Sessions + pairing; ONBOARDING.md, AGENTS.md                              | Fixed fee or days                                                  |
| **Keystone Managed QA**       | Keystone operates the framework for them: runs, triage, defects, KPIs, release gates, monthly quality report                                        | Their framework, our operation; local or their CI                         | Monthly retainer, outcome KPIs                                     |
| **Keystone Upgrade**          | New library versions with migration notes; new capabilities as they ship                                                                            | `delivery release` per upgrade                                            | Included in licence                                                |

## Editions

| Capability                                                                                                                         | Essentials | Professional |    Regulated     |
| ---------------------------------------------------------------------------------------------------------------------------------- | :--------: | :----------: | :--------------: |
| Web and API functional, API layers L0–L4 from OpenAPI / Swagger 2.0                                                                |     ✓      |      ✓       |        ✓         |
| Domain layout, tags, run policy, CI gates, summaries, defect bundles                                                               |     ✓      |      ✓       |        ✓         |
| Rule engine (books + agile), design check, release gate, KPIs                                                                      |     ✓      |      ✓       |        ✓         |
| Non-functional lenses: performance, security, accessibility, render, responsive, visual, resilience                                |     —      |      ✓       |        ✓         |
| Email/OTP, database checks, environment knowledge, deploy-triggered runs                                                           |     —      |      ✓       |        ✓         |
| Mobile (native, hybrid, mobile web) and device clouds                                                                              |     —      |      ✓       |        ✓         |
| Test management, secrets vaults, notifications, coding agents                                                                      |  one each  |     all      |       all        |
| Product portfolio (several products in one framework)                                                                              |     —      |      ✓       |        ✓         |
| Ecosystem assessment, re-run quarterly                                                                                             |    once    |      ✓       |        ✓         |
| Standards rule packs and audit evidence (ISO 29119/25010, IEEE 730/1012, FDA, IEC 62304, ISO 26262, DO-178C, PCI DSS, GDPR, HIPAA) |     —      |      —       |        ✓         |
| Traceability requirement ↔ case ↔ evidence ↔ defect ↔ ticket, signed run records                                                   |   basic    |     full     | full + retention |

## The octopus: one brain, many tentacles

Status as built in the library today (✓ built, ◐ built, live proof pending, ○ planned). Every tentacle keeps an open-source or free option (catalogue/integrations.json).

| Tentacle (QA branch / ecosystem)                             | Today | Open source / free                                | Commercial                            |
| ------------------------------------------------------------ | :---: | ------------------------------------------------- | ------------------------------------- |
| Web UI functional                                            |   ✓   | Playwright                                        | (BrowserStack, LambdaTest browsers)   |
| API functional, contract layers                              |   ✓   | Playwright request, OpenAPI/Swagger               | —                                     |
| Consumer-driven contracts                                    |   ○   | Pact                                              | PactFlow                              |
| Mobile native, hybrid                                        |   ◐   | Appium + local emulator                           | BrowserStack, Sauce Labs, LambdaTest  |
| Mobile web                                                   |   ✓   | Playwright emulation                              | device clouds                         |
| Performance                                                  |   ✓   | k6                                                | (k6 Cloud)                            |
| Security (DAST)                                              |   ✓   | OWASP ZAP                                         | —                                     |
| Accessibility                                                |   ✓   | axe-core                                          | —                                     |
| Visual, render, responsive                                   |   ✓   | Playwright, pixel diff                            | —                                     |
| Resilience (fault injection)                                 |   ✓   | Playwright routing                                | —                                     |
| Data at the source                                           |   ✓   | PostgreSQL, MySQL/MariaDB, MongoDB/FerretDB       | cloud databases                       |
| Email and one-time codes                                     |   ✓   | Mailpit                                           | Mailosaur                             |
| Localization                                                 |   ○   | —                                                 | —                                     |
| Compliance / privacy                                         |   ○   | rules engine                                      | —                                     |
| Messaging (Kafka, MQ), GraphQL, gRPC, desktop, AI evaluation |   ○   | —                                                 | —                                     |
| Test management                                              |   ✓   | Kiwi TCMS (live-proven), TestLink, Qase free      | Xray, TestRail, Azure Test Plans      |
| CI                                                           |   ✓   | Jenkins, GitLab, Gitea/Forgejo                    | GitHub Actions, Azure Pipelines       |
| Secrets                                                      |   ✓   | OpenBao/Vault, Infisical, Keychain                | 1Password, Bitwarden, AWS, Azure, GCP |
| Notifications                                                |   ✓   | Mattermost, ntfy, webhook                         | Slack, Teams                          |
| Trackers (read tickets, file bugs)                           |   ○   | GitHub Issues, GitLab, Gitea, Redmine             | Jira, Azure Boards, Linear            |
| Code and quality platforms                                   |   ○   | SonarQube                                         | SonarQube Cloud                       |
| Cloud infrastructure discovery                               |   ○   | Terraform/OpenTofu, compose, Kubernetes manifests | AWS, Azure, GCP APIs                  |
| Coding agents (client opt-in)                                |   ✓   | OpenCode, Continue, Goose, Cline + Ollama         | Claude Code, Codex, Copilot           |

## Acme: the battleground

- **Acme** — Keystone's test client. **keystone-acme** — its generated framework (GitHub). **acme-forge** — its product portfolio; every product is `forge-…`: forge-shop-web, forge-orders-api, forge-web, forge-api, forge-mobile.
- Rule: every capability ships only after it ran on acme-forge; every real defect found there is filed with evidence and traced both ways (that pain is what Keystone sells to fix).
