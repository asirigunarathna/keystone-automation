# Engagement assessment

Rule DEL-001: every engagement starts here. The assessment produces the client's `profile.json`, which the framework generator turns into their framework (`npm run ks -- init --profile`).

## Score each dimension 1–5

| Dimension                  | 1                          | 3                        | 5                                           | Feeds                   |
| -------------------------- | -------------------------- | ------------------------ | ------------------------------------------- | ----------------------- |
| Coverage by type and level | ad hoc, UI only            | functional at UI and API | risk-based across levels and non-functional | `wants`                 |
| Stability                  | frequent flaky red         | some flakes, tracked     | flakes quarantined and fixed in two weeks   | run policy, quarantine  |
| Duplication                | copied tests per suite     | partial reuse            | one case, many suites                       | migration plan          |
| Run cost                   | full suites everywhere     | some selection           | affected-only early, full at gates          | sustainability config   |
| CI integration             | manual runs                | some pipelines           | policy-driven gates                         | `constraints.ci`        |
| Test data                  | shared, mutable, real data | partly synthetic         | factories, no personal data                 | data module, policy     |
| Environments               | unstable, undocumented     | documented               | reproducible, resettable                    | `environments`, compose |
| Testability                | no test ids, no logs       | some ids, logs           | agreed test-id contract, observability      | locator contract        |
| Contracts                  | none                       | OpenAPI exists           | spec maintained and enforced                | `facts: openapi`        |
| Team skills                | manual only                | mixed                    | engineers own automation                    | tool choice, handover   |
| AI policy                  | none                       | allowed, unmanaged       | defined, supervised                         | `constraints.aiEnabled` |

**Testability score** = average of Testability, Environments and Contracts; below 3 means fixing testability is the first workstream, before scaling automation.

## Decide

- **Engagement type:** greenfield, augmentation (keep and integrate existing suites) or modernization (migrate gradually) — DEL-002.
- **Wants:** capability keys from `catalogue/capabilities.json`, by risk.
- **Tools:** the catalogue default unless a selection criterion says otherwise; record each non-default as a one-line decision: _capability — tool — criterion — evidence_.

## Output

A reviewed `profile.json` (see `catalogue/profile.example.json`) and the scored table above, kept with the engagement.
