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

## Four reusable knowledge homes

| Home                  | Canonical home                                      | Holds                                                                                              | Feeds                                                                     |
| --------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **1. Rules**          | [`../rules/`](../rules/)                            | Sourced, broadly applicable QA/QE principles; normative requirements for deterministic enforcement | Licensed rule engine, design checks and gates                             |
| **2. Best practices** | [`../best-practices/`](../best-practices/README.md) | Reviewed recommendations tied to a specific tool, stack or domain                                  | People and agent workflows when that context applies                      |
| **3. Skills**         | [`./`](./)                                          | Repeatable workflows for people or agents; links to canonical rules and practices                  | Guided work, research, authoring, supervision and triage                  |
| **4. Catalogue**      | [`../catalogue/`](../catalogue/)                    | Structured facts: tools, capabilities, statuses, levels and mappings                               | Client assessment, guided CLI choices and generated product configuration |

The four homes are distinct, but may be linked by stable references. A fact belongs in one canonical home; guidance may point to that fact without copying or reinterpreting it. In particular, **the catalogue is the fourth home**: it is structured data, not another skills or rules folder.

## Governance and evidence (not additional knowledge homes)

| Control plane            | Canonical home                                                          | Role                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Product direction        | [`keystone-product/references/`](keystone-product/references/README.md) | Owner-approved vision, strategy, SRS and release plan; decides what Keystone should build and when   |
| Evidence and disposition | [`../knowledge/`](../knowledge/README.md)                               | Incoming sources, provenance, claim reviews and owner decisions; unreviewed evidence is not approved |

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
| Product capability and coverage matrices                 | the current version in [`docs/matrices/`](../docs/matrices/README.md)                                         | `npm run matrices`     |

Versioned PDFs and their source fingerprints are retained with each publication. Use the latest version referenced by the corresponding README; do not edit archived versions.
