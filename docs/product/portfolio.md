# 3 · Commercial portfolio

What the owner sells. Every offering is the same protected library and generator configured differently; nothing is forked per client. Prices are the owner's decision (OD-1 in the [plan](plan.md)); this page fixes the shape.

## Offerings

| Offering                  | The client gets                                                                                                                | Delivered as                                                        | Commercial model (proposed)                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Assess**                | A scan of tickets, code, tools, pipelines, cloud and integrations; a report of as-is, to-be, the route, the risks and the cost | `npx keystone assess` in a trial framework; Markdown, HTML, PDF     | Fixed fee; credited to a Framework licence                                      |
| **Framework**             | Their own generated framework keystone-<client> on the licensed library, working with the tools they already use               | Guided CLI → generated repository → versioned deliveries (ADR 0015) | Annual licence per client, term = contract (≤ 12 months, ADR 0016), in editions |
| **Enablement**            | Onboarding, training on their framework, first packs completed with their testers                                              | Sessions and pairing; ONBOARDING.md, AGENTS.md                      | Fixed fee or days                                                               |
| **Managed QA**            | Keystone operates the framework: runs, triage, defects, KPIs, release gates, monthly quality report                            | Their framework, our operation; local or their CI                   | Monthly retainer with outcome KPIs                                              |
| **Data and BI Assurance** | Data pipelines, warehouses, migrations and dashboards tested and reconciled, with certification evidence                       | A pack in their framework; assessment of their data estate          | Add-on per data domain (proposed)                                               |
| **AI Assurance**          | Their LLM, RAG, agent and ML features evaluated and gated like any release                                                     | A pack in their framework                                           | Add-on (proposed)                                                               |
| **Upgrade**               | New library versions with migration notes; new tools and branches as they ship                                                 | `delivery release` per upgrade                                      | Included in the licence                                                         |

## Editions of the Framework

| Capability                                                                                                                          |   Essentials   | Professional |         Regulated         | Today  |
| ----------------------------------------------------------------------------------------------------------------------------------- | :------------: | :----------: | :-----------------------: | :----: |
| Web and API functional; API layers L0–L4 from OpenAPI or Swagger 2.0                                                                |       ✓        |      ✓       |             ✓             |   ✓    |
| Domain layout, tags, run policy, CI gates, summaries, defect bundles                                                                |       ✓        |      ✓       |             ✓             |   ✓    |
| QA engine: rules, design check, release gate, KPIs                                                                                  |       ✓        |      ✓       |             ✓             |   ✓    |
| Open-source tools at parity (Cypress, Selenium, WebdriverIO, JMeter, Gatling, Locust …)                                             | one per branch |     all      |            all            | 0.10.0 |
| Commercial tools driven on the client's licence (NeoLoad, LoadRunner, Tosca, Applitools …)                                          |       —        |      ✓       |             ✓             | 0.10.0 |
| Non-functional branches: performance, security, accessibility, visual, render, responsive, resilience                               |       —        |      ✓       |             ✓             |   ✓    |
| Email and one-time codes, data checks, environment knowledge, deploy-triggered runs                                                 |       —        |      ✓       |             ✓             |   ✓    |
| Mobile (native, hybrid, mobile web) and device clouds                                                                               |       —        |      ✓       |             ✓             | 0.9.0  |
| Integrations: test management, secrets, notifications, trackers, coding agents                                                      |    one each    |     all      |            all            |   ✓    |
| Product portfolio (several products in one framework)                                                                               |       —        |      ✓       |             ✓             |   ✓    |
| Data quality, warehouse and BI testing                                                                                              |       —        |      ✓       |             ✓             | 0.10.0 |
| AI and ML evaluation                                                                                                                |       —        |      ✓       |             ✓             | 0.11.0 |
| Risk-based selection with explanations                                                                                              |     basic      |      ✓       |             ✓             | 0.10.0 |
| Supervised agent workflow (client's agents)                                                                                         |  drafts only   |      ✓       |    ✓ with audit trail     | 0.11.0 |
| Quality intelligence and ROI dataset                                                                                                |    summary     |      ✓       |             ✓             | 0.11.0 |
| SBOM, provenance, signed evidence                                                                                                   |       —        |      —       |             ✓             | 1.0.0  |
| Ecosystem assessment                                                                                                                |      once      |  quarterly   |         quarterly         | 0.10.0 |
| Standards rule packs and audit evidence (ISO 29119, 25010, IEEE 730/1012, FDA, IEC 62304, ISO 26262, DO-178C, PCI DSS, GDPR, HIPAA) |       —        |      —       |             ✓             |   ✓    |
| Traceability requirement ↔ case ↔ evidence ↔ defect ↔ ticket                                                                        |     basic      |     full     | full, signed and retained |   ✓    |

The branches and tools behind each row are in [capabilities](capabilities.md); the licence enforces the edition (#491). **Today** shows what a client can buy now (✓) or the release that brings it; client-facing material shows only what is available.
