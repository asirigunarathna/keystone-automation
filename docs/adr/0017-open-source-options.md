# 0017 — Every integration has an open-source or free option

- Status: accepted (owner direction, 2026-10-10)
- Date: 2026-10-10
- Cards: #117, #261, #118, #46, #47 · Extends: ADR 0004 (ports and adapters), ADR 0011 (deterministic by default)

## Context

Keystone plugs into each client's stack through ports and adapters. Until now the adapters followed the market leaders (Xray, TestRail, BrowserStack, Slack, 1Password …). Many clients cannot or will not pay for another licence, run air-gapped, or standardise on open-source tooling. The owner's direction: Keystone must give every client an open-source or free option in every integration category, beside the commercial ones, so the choice of tool is the client's and never a cost of adopting Keystone.

## Decision

1. **Every integration category offers at least one built option that is open source or free to use.** "Free" means a free tier that covers a small team's test automation without a time limit; a trial does not count.
2. **The catalogue records the options** (`catalogue/integrations.json`): category, port, adapter, tool, licence (`open-source`, `free-tier`, `commercial`), status (`built`, `planned`) and card. A test fails when a category has no built open-source or free option, so the rule cannot erode.
3. **Choosing among open-source tools:** active maintenance and releases in the last year; a stable, documented API; self-hostable with a container image; a permissive or copyleft licence that lets clients run it internally (GPL services are fine to call over an API; Keystone does not link their code).
4. **Open-source tools are first-class:** the same port contract, tests against stand-ins of their API, the same generator wiring (profile `constraints.*`) and the same guide as the commercial options.
5. **Defaults favour what costs nothing to start**: the generator's defaults are open-source or free (environment secrets, Mailpit, local Appium, JUnit/HTML results); commercial tools are selected explicitly.

## Choices per category (2026-10)

| Category              | Open source / free (built)                                              | Commercial (built)                                   |
| --------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------- |
| Secrets               | OpenBao and Vault (KV over HTTP), Infisical, macOS Keychain, CI env     | 1Password, Bitwarden SM (free tier), AWS, Azure, GCP |
| Test management       | Kiwi TCMS, TestLink, Qase (free tier)                                   | Xray, TestRail, Azure Test Plans                     |
| Notifications         | Mattermost, ntfy, generic webhook, Slack (free tier)                    | Microsoft Teams                                      |
| CI                    | Jenkins, GitLab CE, Gitea / Forgejo Actions, GitHub Actions (free tier) | Azure DevOps                                         |
| Mailboxes             | Mailpit                                                                 | Mailosaur                                            |
| Device and browser    | local Appium and Playwright emulation                                   | BrowserStack, Sauce Labs, LambdaTest                 |
| Data sources          | PostgreSQL, MySQL/MariaDB, MongoDB drivers                              | (cloud databases through the same drivers)           |
| Deploy triggers       | GitLab, Jenkins, Gitea/Forgejo, Argo CD notifications, GitHub Actions   | Azure DevOps                                         |
| AI authoring (opt-in) | Playwright test agents with any MCP client; local models through Ollama | hosted model providers                               |

## Consequences

- New categories ship with their open-source option, or with a planned card for it and a recorded reason.
- The catalogue test is a ratchet: removing the last open-source option of a category fails verify.
- Commercial adapters stay supported; the client's profile chooses.
