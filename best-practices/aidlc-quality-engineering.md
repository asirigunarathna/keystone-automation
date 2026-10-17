# Quality engineering inside an AI-DLC workflow

- **Status:** Reviewed and accepted for Keystone's internal best-practices library
- **Reviewed:** 2026-10-17
- **Scope:** Teams running the open AI-DLC workflow (awslabs/aidlc-workflows 2.x) with the Keystone `keystone-qe` plugin (ADR 0024). Not applicable to teams without an AI-DLC workflow; their equivalents are the general rules cited below.
- **Owner decision:** The owner asked on 2026-10-17 for every QA/QE practice of AWS AI-DLC that Keystone lacked to be placed in the right bucket; this note holds the parts that only make sense inside an AI-DLC run.

## Context

AI-DLC drives coding agents through gated stages. Its general testing ideas are now Keystone rules
(STR-017, STR-018, TQA-008, TQA-009, FUN-010, REQ-009, AIG-007, AIG-008, DAT-007, NFR-012,
NFR-013). What remains here depends on AI-DLC's own vocabulary and controls: scopes, test strategy
levels, the Testing Posture fields and the Code Generation conventions.

## Practice

1. **Size test volume with AI-DLC's test strategy, floored by Keystone risk.** AI-DLC's levels are
   Minimal (one test per requirement plus a happy-path floor per component, unit level), Standard
   (5–8 tests per component, unit plus integration at key boundaries) and Comprehensive (10–15 per
   component, all types where NFRs exist). Use them as volume guides only: a high-risk Keystone
   domain gets every technique its risk demands (DES-010) whatever the level, and a `bugfix` or
   `security-patch` regression may sit at the narrowest level that reproduces the defect.
2. **Record the posture the team actually follows.** `## Testing Posture` in the space's `team.md`
   carries `Methodology` (tdd, bdd, atdd, test-after, custom) and `Ordering`. Code Generation reads
   them literally: TDD plans red, green, refactor per layer; BDD writes scenarios per observable
   slice across layers; ATDD writes acceptance tests before the cross-layer feature. Do not record
   TDD when the team works test-after: the agent will plan to it and the plan will be wrong.
   `npx keystone aidlc init --posture tdd` records TDD only where nothing is affirmed.
3. **Use `keystone-qe-tdd` for test-first change, `feature` or `enterprise` for full lifecycle.** The
   test-design stage writes the failing acceptance tests on all four routes; the release-gate sensor
   blocks Build and Test on NO-GO.
4. **Keep the runner ready before the first red.** On new projects, bootstrap the Keystone framework
   and the exact unit-scoped command before the first test-first step; on existing ones, run it once
   first. A red that fails because the runner is missing proves nothing (TQA-009).
5. **Ask for testability hooks in generated UI.** AI-DLC's code generation guide adds stable
   `data-testid` attributes (`{component}-{element-role}`, kebab-case, never index-based) to
   interactive elements. Point Keystone at the attribute the product uses (per-system
   `testIdAttribute`) and keep user-facing locators first (AUT-002); test ids are the fallback the
   page-object conformance scan (#617) relies on when roles are ambiguous.
6. **Treat AI-DLC's sensors as the stage view and Keystone's gate as the release view.** AI-DLC
   records a failed or missing worker as a pass with a note; the keystone-qe workers exit 127 without
   Keystone so "unavailable" is visible, and the doctor check flags it. Do not read an AI-DLC sensor
   pass with a note as evidence.

## Evidence

| Source                                                                                                                                    | Reviewed revision      | Supports |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | -------- |
| awslabs/aidlc-workflows `core/aidlc-common/protocols/stage-protocol.md` §8 Test Strategy                                                  | `13544e5` (2026-10-17) | 1        |
| awslabs/aidlc-workflows `core/memory/org.md` Testing Posture; `core/aidlc-common/stages/construction/code-generation.md` Testing Contract | `13544e5`              | 2, 4     |
| awslabs/aidlc-workflows `core/knowledge/aidlc-developer-agent/code-generation-guide.md` automation-friendly code                          | `13544e5`              | 5        |
| awslabs/aidlc-workflows `docs/reference/07-sensor-system.md` kind and command contract                                                    | `13544e5`              | 6        |
| Keystone container proof of keystone-qe against a fresh AI-DLC build (#622, PR #623)                                                      | 2026-10-17             | 3, 6     |

Refresh this note when AI-DLC changes its test strategy levels, the Testing Posture fields or the
sensor contract.
