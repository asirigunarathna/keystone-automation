# Keystone repository knowledge map

Read the [skills index](../../README.md) for the topic-to-source and PDF index.

## Working sequence

1. `npm run roadmap`; then use the board card and `docs/work-policy.md` to establish scope.
2. Read `AGENTS.md` and only the topic-specific source listed in the index.
3. Keep the source of truth in its established location. Skills direct agents to it; they are not a second documentation system.
4. Make the smallest relevant change, validate with the documented command, and record the result in the handoff.

## Authority and proposals

- Root `AGENTS.md` is binding contributor guidance.
- `skills/keystone-product/references/README.md` identifies the canonical product chapters; `docs/product/` is generated for human reference and PDF building.
- Architecture rules and ADRs govern implementation boundaries.
- The deterministic rule engine is Keystone product IP; read [ADR 0015](../../../docs/adr/0015-client-delivery.md) for the engine and client scaffold boundary and [ADR 0016](../../../docs/adr/0016-locked-library-and-client-licences.md) for the licensed library model. Do not package the engine as skills or copy Keystone source into client workspaces.
- `rules/` holds sourced QA/QE rules of thumb; `best-practices/` holds reviewed tool-, stack-, or domain-exclusive practices; `skills/` holds reusable workflows. Do not duplicate rule text in a skill.
- `catalogue/` holds factual structured inventories and mappings. Review selection heuristics separately as a rule or best practice.
- `knowledge/` holds incoming evidence, proposals and dispositions; lexical matches do not imply approval. See its README for the review lifecycle.
- PDFs under `docs/product/`, `docs/marketing/` and `docs/matrices/` are generated human references. Their Markdown/JSON inputs remain authoritative.

## Skill maintenance

- Keep each skill focused on one task and put detailed material in its `references/`.
- Match the Agent Skills `name` to the containing directory.
- Keep Keystone `version` and `trust` under string-valued frontmatter `metadata`.
- Run `node scripts/skills.mjs eval` after changing a skill. Do not mark a new skill reviewed until its guidance and examples have been reviewed.
