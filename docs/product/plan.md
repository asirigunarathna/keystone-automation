# Keystone — plan

Releases, in the order the work happens. Within a release, cards run top to bottom. Every card cites its SRS ids ([srs.md](srs.md)); this list changes only when the owner's thinking changes (brainstorm first, then update [vision-strategy.md](vision-strategy.md) and this plan).

## 0.9.0 — Mobile, client onboarding, evidence (milestone M4)

| Order | Card           | Outcome                                                                                                            | SRS                 |
| ----- | -------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------- |
| 1     | #483           | This product set governs every session                                                                             | —                   |
| 2     | #484           | Keystone and generated frameworks pass SonarQube Cloud                                                             | NFR-2, NFR-3, GEN-4 |
| 3     | #488           | Tracker adapters (GitHub, GitLab, Gitea, Redmine, Jira, Azure Boards, Linear)                                      | ADP-3               |
| 4     | #485           | Defects traced both ways to cases, evidence, tickets                                                               | TRC-3               |
| 5     | #486           | Acme's real defects filed with evidence                                                                            | BTG-2               |
| 6     | #53, #27, #116 | Mobile proven on a free local Android emulator (forge-mobile, forge-shop-mobile); device clouds only on free plans | CAP-4, BTG-3        |
| 7     | #487           | Guided CLI builds a client profile                                                                                 | GEN-2, NFR-6        |
| 8     | #261, #223     | Deploy-triggered demo from keystone-acme; local runner proof (owner's two commands)                                | OPS-1, OPS-2        |
| 9     | #379           | Owner reviews the client guide and strategy documents                                                              | —                   |
| 10    | #136           | Release 0.9.0                                                                                                      | —                   |

## 0.10.0 — Ecosystem assessment (milestone M8)

| Order | Card       | Outcome                                                     | SRS          |
| ----- | ---------- | ----------------------------------------------------------- | ------------ |
| 1     | #489       | `npx keystone assess`: as-is, to-be, route (ADR 0018 first) | ASM-1..6     |
| 2     | #490       | Code-quality and cloud discovery adapters                   | ADP-4        |
| 3     | #114, #113 | Localization lens; Pact contracts                           | CAP-5, CAP-6 |

## 1.0.0 — Distribution and commercial launch (milestone M6)

| Order | Card                | Outcome                                                          | SRS          |
| ----- | ------------------- | ---------------------------------------------------------------- | ------------ |
| 1     | #492                | Protection review; owner chooses layers                          | DEL-3        |
| 2     | #491                | Editions enforced by the licence                                 | DEL-5        |
| 3     | #378                | Lock and licences active; client licences issued                 | DEL-2, DEL-3 |
| 4     | #59, #60 (proposed) | Upgrade awareness; continuous scanning of the IP                 | DEL-4        |
| 5     | #138                | Release 1.0.0; first paying client onboarded through the journey | —            |

## After 1.0.0 (backlog, by value)

#48 stack modules (GraphQL, gRPC, messaging, desktop, AI evaluation) · #287 compliance checks · #493 signed run records · bridges #72, #73, #200, #202 · #279 supervised AI adapter · #280, #282, #201 API negative and security testing · #204 ephemeral dependencies · #203 monitoring links.

## Owner decisions open

| Id   | Decision                                                                                           | Needed by                  |
| ---- | -------------------------------------------------------------------------------------------------- | -------------------------- |
| OD-1 | Prices for Assess, licence editions, Enablement, Managed QA                                        | 1.0.0                      |
| OD-2 | Protection layers after the #492 review                                                            | 1.0.0                      |
| OD-3 | Accept or drop proposed cards (marked 🟧 on the board)                                             | any time                   |
| OD-4 | Whether AWS (free plan) is used for anything beyond what local tools cover; never upgrade the plan | when a capability needs it |

## Standing rules for the owner's accounts

- Free plans stay free plans; no paid plan, no owner card is ever used. AWS: never press "Upgrade plan".
- Tokens and passwords live in the owner's macOS Keychain (`keystone-licence-k2026a`, `sonarcloud-token`, `acme-forge-admin`); never in repos, logs or chat replies.
