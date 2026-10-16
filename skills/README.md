# Keystone skills and knowledge map

Keystone's internal agent guidance is organized into reusable Agent Skills and tool-specific best practices. Rules and catalogues remain canonical machine-readable sources for deterministic tooling; product references are canonical in the product skill; generated docs, indexes and PDFs are derived views. Knowledge intake records evidence and review candidates; it never promotes changes without owner approval.

## Skills

| Skill                                                     | Use it for                                                               | Knowledge and checks                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [keystone-repo-guide](keystone-repo-guide/SKILL.md)       | Finding the right Keystone source, policy and human reference for a task | [Repository knowledge map](keystone-repo-guide/references/repo-map.md) |
| [keystone-product](keystone-product/SKILL.md)             | Applying approved product intent, strategy, requirements and plan        | [Canonical product chapters](keystone-product/references/README.md)    |
| [author-case](author-case/SKILL.md)                       | Writing or changing a Keystone test case                                 | `evals.json`, `example.spec.ts`                                        |
| [triage-failure](triage-failure/SKILL.md)                 | Triage of a failed run or release gate                                   | `evals.json`                                                           |
| [test-agent-supervision](test-agent-supervision/SKILL.md) | Supervising agent-assisted test planning, generation and repair          | `evals.json`; draft pending review                                     |

Each skill is an [Agent Skills](https://agentskills.io/specification) directory with `SKILL.md` metadata and instructions. Keystone-specific `version` and `trust` are stored as string values in `metadata`; trust moves from `draft` to `reviewed` to `trusted`. The adjacent `evals.json` is Keystone's validation record and is not part of the Agent Skills format.

Run `node scripts/skills.mjs list` to see the skills and `node scripts/skills.mjs eval` to validate their metadata, references and examples. Keep skill bodies focused; add a `references/` file only when the detail is useful on activation but too long for the skill entrypoint.

## Knowledge categories

| Category                                           | Canonical home                                                          | Boundary                                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| QA/QE rules of thumb                               | [`../rules/`](../rules/)                                                | Sourced, broadly applicable QA/QE principles and their deterministic enforcement              |
| Tool-, stack-, or domain-exclusive recommendations | [`../best-practices/`](../best-practices/README.md)                     | Context-bound practices that do not transfer without changing their meaning                   |
| Reusable workflows                                 | [`./`](./)                                                              | Methods that apply across tools; link to rules instead of duplicating normative text          |
| Product direction and requirements                 | [`keystone-product/references/`](keystone-product/references/README.md) | Owner-approved vision, strategy, SRS and plan                                                 |
| Factual registries and mappings                    | [`../catalogue/`](../catalogue/)                                        | Machine-readable inventory, definitions and mappings; decision heuristics need classification |
| Incoming evidence and owner dispositions           | [`../knowledge/`](../knowledge/README.md)                               | Unreviewed intake, provenance, proposals, and review state; not approved knowledge            |

## Canonical knowledge

| Topic                                                        | Canonical source                                                                                                                                                                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contributor rules and session workflow                       | [`AGENTS.md`](../AGENTS.md), [`docs/work-policy.md`](../docs/work-policy.md), [`docs/branching.md`](../docs/branching.md), [`docs/sustainability.md`](../docs/sustainability.md)                                       |
| Architecture and extension boundaries                        | [`docs/architecture.md`](../docs/architecture.md), [`docs/api-layers.md`](../docs/api-layers.md), [`docs/extending.md`](../docs/extending.md), [`docs/adr/`](../docs/adr/)                                             |
| Product intent, capabilities, requirements and release order | [`keystone-product/references/README.md`](keystone-product/references/README.md); `docs/product/` is generated                                                                                                         |
| Test design and execution policy                             | [`docs/test-architecture.md`](../docs/test-architecture.md), [`docs/execution.md`](../docs/execution.md), [`docs/rules.md`](../docs/rules.md), [`rules/`](../rules/), [`best-practices/`](../best-practices/README.md) |
| Client setup and integration practice                        | [`docs/agents.md`](../docs/agents.md), [`docs/contributing.md`](../docs/contributing.md), [`docs/engagement/`](../docs/engagement/)                                                                                    |
| Intake, evidence and proposals                               | [`scripts/knowledge.mjs`](../scripts/knowledge.mjs), [`knowledge/`](../knowledge/README.md), [`catalogue/`](../catalogue/)                                                                                             |

When these sources disagree, follow the repository's governing instructions and the source closest to the topic. Do not silently turn a proposal or market input into an approved product requirement.

## Generated PDF references

PDFs are derived outputs. Edit their Markdown/JSON inputs, then regenerate rather than editing a PDF:

| Reference                                                | Current output                                                                                                | Regenerate             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------- |
| Product vision, capabilities, SRS, gap analysis and plan | Generated from [`keystone-product/references/`](keystone-product/references/) into the versioned product book | `npm run product:book` |
| Client-facing offering and editions                      | [`docs/marketing/keystone-brochure-v1.1.0.pdf`](../docs/marketing/keystone-brochure-v1.1.0.pdf)               | `npm run brochure`     |
| Product capability and coverage matrices                 | [`docs/matrices/keystone-matrices-v1.1.0.pdf`](../docs/matrices/keystone-matrices-v1.1.0.pdf)                 | `npm run matrices`     |

Versioned PDFs and their source fingerprints are retained with each publication. Use the latest version referenced by the corresponding README; do not edit archived versions.
