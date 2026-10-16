---
name: keystone-repo-guide
description: Navigate Keystone's product, architecture, contributor policy, test practice, knowledge intake and generated reference PDFs. Use when starting work in this repository, deciding which document is authoritative, or preparing a handoff.
metadata:
  version: '1.0.0'
  trust: draft
---

# Orient in the Keystone repository

Use this skill at the start of repository work or when knowledge appears to be spread across documents.

1. Read the root `AGENTS.md` and follow its session, work-card, authorship and validation rules.
2. Use [the repository knowledge map](references/repo-map.md) to find the narrow canonical source for the task. Do not copy whole documents into a skill.
3. For product scope, read `skills/keystone-product/references/README.md` first and follow its chapters and plan. `docs/product/` is generated. Do not change the product direction without the owner's agreement.
4. For structural changes, read `docs/architecture.md` and the relevant ADR before editing.
5. For execution and test changes, read `docs/test-architecture.md` and the specific policy or rule cited by the change.
6. Treat knowledge intake and catalogue content as evidence or proposals until the owner accepts them.
7. Treat Keystone's deterministic rule engine and rule base as product IP. Do not convert its logic or rule definitions into Agent Skills; skills are optional agent-facing procedures for finding or using approved capabilities, not the engine or a substitute for its deterministic decisions.
8. For client delivery, follow ADR 0015 and ADR 0016: generate a client scaffold that depends on the licensed Keystone library and contains no Keystone source. Do not copy `src/`, internal rules, signing keys or implementation details into a client workspace. A signed licence is an entitlement, not source encryption; never promise that code running on client-controlled machines cannot be inspected.
9. Keep Markdown, code and JSON as sources of truth. Regenerate a PDF using the command in the knowledge map; never edit a generated PDF directly.
10. Before handing work back, update its board card and the next-session handoff with what changed, what remains, and the next action.

This skill is a navigation layer. The linked source documents and their own requirements take precedence over this summary.
