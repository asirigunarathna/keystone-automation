# Onboarding playbook

From first conversation to handover, the same steps for every client.

| #   | Step                                      | Command or artefact                                                                                                                                                                   | Rule             |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 1   | Assess and score                          | `npx keystone assess --repo <dir>...` ([assessment.md](assessment.md))                                                                                                                | DEL-001          |
| 2   | Write and review the profile              | `npm run ks -- client new` (guided: systems, domains and risks, capabilities, a tool per capability, CI, secrets, tracker, test plan; `--from profile.json` to edit) → `profile.json` | STR-001          |
| 3   | Record the delivery                       | `npm run ks -- delivery init --client <c> --profile profile.json`, then `delivery release` (ADR 0015)                                                                                 | DEL-003          |
| 4   | Generate the framework                    | `npm run ks -- delivery build --client <c> --version <x.y.z> --repo <dir>` → the client's repository, `TEST-STRATEGY.md`                                                              | STR-002          |
| 5   | Describe systems under test               | `compose/sut.yaml` with probes, `client.config.ts` environments                                                                                                                       | DAT-003          |
| 6   | Agree the test-id contract                | [locator-strategy.md](../locator-strategy.md)                                                                                                                                         | AUT-002          |
| 7   | Build domains                             | ui → flows → tests; API layers from OpenAPI; generated clients for L3/L4                                                                                                              | AUT-001, LAY-003 |
| 8   | Register roles and known failures         | `shared/fixtures` (`authRoles`), `known-failures.json`                                                                                                                                | DEF-002          |
| 9   | Run locally first                         | `npm run sut:up`, `npm run ks -- run --trigger pre-stage --target container`                                                                                                          | EXE-002          |
| 10  | Wire the client's CI to shared gates only | `ci.yml` or the client's CI template                                                                                                                                                  | EXE-001          |
| 11  | Promote and deliver                       | `npm run ks -- delivery release` and `delivery build --repo` (ADR 0015)                                                                                                               | DEL-003          |
| 12  | Hand over                                 | glossary, contributing guide, a walkthrough of `summary.md`, `TEST-STRATEGY.md`                                                                                                       | DEL-004          |
| 13  | Upgrade routinely                         | raise `@keystone/runtime` in the client repo per Keystone release; record with `delivery release`                                                                                     | DEL-005          |

Done when the client's team runs, reads and extends the suite without Keystone's authors.
