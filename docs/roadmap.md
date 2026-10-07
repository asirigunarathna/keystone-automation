# Roadmap

Generated from the [Keystone board](https://github.com/users/asirigunarathna/projects/1) by `npm run roadmap`. Do not edit by hand; change the cards.

**55 cards** · Not Started 33 · In Progress 2 · In Review 0 · Hold 1 · Done 19

## Now

| Card | Status | Summary | Type | Track |
| ---- | ------ | ------- | ---- | ----- |
| [#20](https://github.com/asirigunarathna/keystone-automation/issues/20) | In Progress | Ship 0.3.0 through dev → stage → main and tag it. | release | Governance |
| [#51](https://github.com/asirigunarathna/keystone-automation/issues/51) | In Progress | Every piece of work, by owner or agent, has a categorized card that rebuilds context for any session. | config, process | Governance |
| [#21](https://github.com/asirigunarathna/keystone-automation/issues/21) | Hold | Enforce branch rules on GitHub once the plan supports it. | selection, infra | Platform |

## M1 · Foundation (0.3.0) — 19/21 done

Exit: stable core, web + API modules, sustainability controls, branching, client export, release 0.3.0 on main.

| Card | Status | Summary | Type | Track |
| ---- | ------ | ------- | ---- | ----- |
| [#20](https://github.com/asirigunarathna/keystone-automation/issues/20) | In Progress | Ship 0.3.0 through dev → stage → main and tag it. | release | Governance |
| [#51](https://github.com/asirigunarathna/keystone-automation/issues/51) | In Progress | Every piece of work, by owner or agent, has a categorized card that rebuilds context for any session. | config, process | Governance |
| [#9](https://github.com/asirigunarathna/keystone-automation/issues/9) | Done | A core that never changes per client: validated config, module registry and lifecycle. | architecture | Platform |
| [#10](https://github.com/asirigunarathna/keystone-automation/issues/10) | Done | Browser testing capability and the pattern every future module copies. | module-new, design-pattern | Product |
| [#11](https://github.com/asirigunarathna/keystone-automation/issues/11) | Done | REST API testing with schema contracts, auth strategies and timings. | module-new | Product |
| [#12](https://github.com/asirigunarathna/keystone-automation/issues/12) | Done | Every engagement starts from the same client folder shape in one command. | structure | Delivery |
| [#13](https://github.com/asirigunarathna/keystone-automation/issues/13) | Done | All work is authored by the owner with no tool or assistant footprint. | config, process | Governance |
| [#14](https://github.com/asirigunarathna/keystone-automation/issues/14) | Done | Waste of compute, storage and agent tokens is cut by default in every client. | architecture, config | Platform |
| [#15](https://github.com/asirigunarathna/keystone-automation/issues/15) | Done | Changes move dev → stage → main for the IP and per client, only by PR. | process | Governance |
| [#16](https://github.com/asirigunarathna/keystone-automation/issues/16) | Done | Clients receive only the core and the modules they selected, never the full IP. | architecture | Delivery |
| [#17](https://github.com/asirigunarathna/keystone-automation/issues/17) | Done | One results model and adapter ports so any CI, reporter or agent plugs in without core changes. | architecture, design-pattern | Platform |
| [#18](https://github.com/asirigunarathna/keystone-automation/issues/18) | Done | Modules declare which core they need and clients can pin module versions safely. | architecture | Platform |
| [#19](https://github.com/asirigunarathna/keystone-automation/issues/19) | Done | The repository carries the product name and only safe merge methods. | config, infra | Platform |
| [#34](https://github.com/asirigunarathna/keystone-automation/issues/34) | Done | The IP has a name, a goal and a context anyone can read in a minute. | docs | Governance |
| [#35](https://github.com/asirigunarathna/keystone-automation/issues/35) | Done | What to keep and drop from the earlier Cypress framework. | research | Governance |
| [#36](https://github.com/asirigunarathna/keystone-automation/issues/36) | Done | Architecture and every structural decision written down as ADRs. | architecture, docs | Governance |
| [#37](https://github.com/asirigunarathna/keystone-automation/issues/37) | Done | Every change is checked automatically with the least compute needed. | infra | Platform |
| [#38](https://github.com/asirigunarathna/keystone-automation/issues/38) | Done | Dependencies, ownership and PR checks are maintained with minimal noise. | config, infra | Platform |
| [#39](https://github.com/asirigunarathna/keystone-automation/issues/39) | Done | Repository branches restored to the agreed strategy after parallel work. | infra | Platform |
| [#40](https://github.com/asirigunarathna/keystone-automation/issues/40) | Done | Outcome-based milestones and cards give a bird's-eye view without dates. | process | Governance |
| [#41](https://github.com/asirigunarathna/keystone-automation/issues/41) | Done | One board shows every piece of work, its status and its milestone. | process | Governance |

## M2 · API depth and agents (0.4.0) — 0/7 done

Exit: OpenAPI-driven L0–L4 API layers, MCP agent adapter, issue bundles for failed cases.

| Card | Status | Summary | Type | Track |
| ---- | ------ | ------- | ---- | ----- |
| [#22](https://github.com/asirigunarathna/keystone-automation/issues/22) | Not Started | API testing in five depths from smoke to business journeys, generated from OpenAPI. | module-new | Product |
| [#23](https://github.com/asirigunarathna/keystone-automation/issues/23) | Not Started | Any AI agent can list, run and triage tests through one MCP server. | adapter | Platform |
| [#29](https://github.com/asirigunarathna/keystone-automation/issues/29) | Not Started | Each failed API case packaged as a ready-to-file defect bundle. | adapter | Platform |
| [#42](https://github.com/asirigunarathna/keystone-automation/issues/42) | Not Started | Log in once per role and reuse the session across tests. | module-new | Product |
| [#43](https://github.com/asirigunarathna/keystone-automation/issues/43) | Not Started | Test data created by typed factories and cleaned up automatically. | module-new | Product |
| [#54](https://github.com/asirigunarathna/keystone-automation/issues/54) | Not Started | Bring the API module up to the web module's pattern so every module behaves the same. 🟧 proposed | module-update, refactor | Product |
| [#55](https://github.com/asirigunarathna/keystone-automation/issues/55) | Not Started | One tagging scheme across clients so suites, gates and reports mean the same everywhere. 🟧 proposed | architecture, docs | Governance |

## M3 · Non-functional (0.5.0) — 0/7 done

Exit: perf, responsive, render and a11y modules with budgets reported as metrics.

| Card | Status | Summary | Type | Track |
| ---- | ------ | ------- | ---- | ----- |
| [#24](https://github.com/asirigunarathna/keystone-automation/issues/24) | Not Started | Load and API-timing budgets as first-class test results. | module-new | Product |
| [#25](https://github.com/asirigunarathna/keystone-automation/issues/25) | Not Started | Pages verified across device sizes and breakpoints. | module-new | Product |
| [#26](https://github.com/asirigunarathna/keystone-automation/issues/26) | Not Started | Page render speed (Web Vitals) measured and budgeted per page. | module-new | Product |
| [#28](https://github.com/asirigunarathna/keystone-automation/issues/28) | Not Started | Accessibility violations caught automatically on every page. | module-new | Product |
| [#44](https://github.com/asirigunarathna/keystone-automation/issues/44) | Not Started | Visual regressions caught with reviewed screenshot baselines. | module-new | Product |
| [#45](https://github.com/asirigunarathna/keystone-automation/issues/45) | Not Started | Baseline security scan findings reported as test results. | module-new | Product |
| [#52](https://github.com/asirigunarathna/keystone-automation/issues/52) | Not Started | Choose the load tool the perf module wraps, so #24 starts from a decision. 🟧 proposed | research, selection | Platform |

## M4 · Mobile (0.6.0) — 0/2 done

Exit: native/hybrid via Appium and mobile web emulation under the module contract.

| Card | Status | Summary | Type | Track |
| ---- | ------ | ------- | ---- | ----- |
| [#27](https://github.com/asirigunarathna/keystone-automation/issues/27) | Not Started | Native, hybrid and mobile-web apps tested under the same contract. | module-new | Product |
| [#53](https://github.com/asirigunarathna/keystone-automation/issues/53) | Not Started | Choose the mobile stack before building #27, balancing native depth against maintenance cost. 🟧 proposed | research, selection | Platform |

## M5 · Client ecosystem (0.7.0) — 0/9 done

Exit: notifiers, CI adapters beyond GitHub Actions, secrets providers — any client stack plugs in without core changes.

| Card | Status | Summary | Type | Track |
| ---- | ------ | ------- | ---- | ----- |
| [#30](https://github.com/asirigunarathna/keystone-automation/issues/30) | Not Started | One concise run summary posted to the client's chat. | adapter | Platform |
| [#31](https://github.com/asirigunarathna/keystone-automation/issues/31) | Not Started | Keystone runs natively in Azure DevOps, GitLab and Jenkins. | adapter | Platform |
| [#32](https://github.com/asirigunarathna/keystone-automation/issues/32) | Not Started | Secrets come from the client's vault, never from files. | adapter | Platform |
| [#46](https://github.com/asirigunarathna/keystone-automation/issues/46) | Not Started | Client teams' AI agents draft tests into their workspace for review. | adapter | Delivery |
| [#47](https://github.com/asirigunarathna/keystone-automation/issues/47) | Not Started | Prove the full flow end to end with a first real client repository. | process | Delivery |
| [#61](https://github.com/asirigunarathna/keystone-automation/issues/61) | Not Started | See quality trends across runs instead of single-run snapshots. 🟧 proposed | adapter, research | Product |
| [#62](https://github.com/asirigunarathna/keystone-automation/issues/62) | Not Started | Every engagement follows the same steps from discovery to handover. 🟧 proposed | docs, process | Delivery |
| [#63](https://github.com/asirigunarathna/keystone-automation/issues/63) | Not Started | A one-page view of what each module and adapter gives a client, for scoping engagements. 🟧 proposed | docs | Governance |
| [#64](https://github.com/asirigunarathna/keystone-automation/issues/64) | Not Started | Know which AI test-authoring techniques are worth building before #46. 🟧 proposed | research | Delivery |

## M6 · Distribution (1.0.0) — 0/6 done

Exit: core published as a versioned package, protected branches; Keystone 1.0.0.

| Card | Status | Summary | Type | Track |
| ---- | ------ | ------- | ---- | ----- |
| [#33](https://github.com/asirigunarathna/keystone-automation/issues/33) | Not Started | Clients depend on a versioned core package instead of copied source. | selection, infra | Platform |
| [#57](https://github.com/asirigunarathna/keystone-automation/issues/57) | Not Started | Define what a client may do with delivered Keystone code so the IP stays yours. 🟧 proposed | research, process | Governance |
| [#58](https://github.com/asirigunarathna/keystone-automation/issues/58) | Not Started | Pick where the versioned core package lives and how clients authenticate to it. 🟧 proposed | selection | Platform |
| [#59](https://github.com/asirigunarathna/keystone-automation/issues/59) | Not Started | Client repos see when they are behind Keystone and what an upgrade changes. 🟧 proposed | adapter, infra | Delivery |
| [#60](https://github.com/asirigunarathna/keystone-automation/issues/60) | Not Started | Dependencies and secrets in the IP are scanned continuously at minimal cost. 🟧 proposed | config, infra | Platform |
| [#21](https://github.com/asirigunarathna/keystone-automation/issues/21) | Hold | Enforce branch rules on GitHub once the plan supports it. | selection, infra | Platform |

## Backlog — 0/3 done

Ideas not yet assigned to a milestone. Triage into M1–M6 when picked up.

| Card | Status | Summary | Type | Track |
| ---- | ------ | ------- | ---- | ----- |
| [#48](https://github.com/asirigunarathna/keystone-automation/issues/48) | Not Started | Coverage for GraphQL, gRPC, messaging, desktop and AI features. | module-new, research | Product |
| [#56](https://github.com/asirigunarathna/keystone-automation/issues/56) | Not Started | Settle the authoring pattern client teams and their agents follow, so generated tests stay consistent. 🟧 proposed | design-pattern, research | Delivery |
| [#65](https://github.com/asirigunarathna/keystone-automation/issues/65) | Not Started | Prove the core is as solid as its contract claims. 🟧 proposed | test | Platform |

## Legend

- **Status:** Not Started → In Progress → In Review → Hold → Done (board field).
- **Track:** Product (capabilities) · Platform (core, adapters, infra) · Delivery (client engagements) · Governance (rules, research, releases).
- **Type:** architecture, module-new, module-update, adapter, refactor, design-pattern, structure, config, research, selection, docs, infra, process, test, release.
- 🟧 **proposed:** suggested by the agent, awaiting owner approval.
