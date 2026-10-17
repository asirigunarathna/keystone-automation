# Tool- and domain-specific best practices

This is the canonical home for reviewed recommendations that depend on a particular tool, stack, or domain and do not transfer to another context. Each practice must state its scope, prerequisites, version or review date, rationale, evidence, and owner review status.

## Boundary

- Use [`../rules/`](../rules/) for sourced QA/QE rules of thumb grounded in software testing practice, books, or standards.
- Use [`../skills/`](../skills/) for reusable workflows and methods. A practice first introduced by one tool belongs in a skill when the underlying method transfers across tools.
- Use [`../catalogue/`](../catalogue/) for factual, structured inventories and mappings such as tools, capabilities, integrations, standards, and KPI definitions. A decision heuristic is not merely a fact.
- Use the product references in [`../skills/keystone-product/references/`](../skills/keystone-product/references/README.md) for approved Keystone direction.
- Keep new and unreviewed material in [`../knowledge/`](../knowledge/README.md). Nothing moves here automatically.

## Review record

An accepted practice must identify:

1. The tool, stack, version, or domain where it applies, including exclusions.
2. Why it is context-specific and cannot be generalized without changing its meaning.
3. A dated, verifiable source and the evidence supporting the recommendation.
4. Its relationship to Keystone product direction and any relevant skill, rule, catalogue entry, or requirement.
5. An owner decision and a review date or freshness condition.

## Practices

| Practice                                                                                         | Scope                                                                     | Review                                                                                     |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [Playwright test-agent, CLI and MCP workflow](playwright-agent-workflow.md)                      | Playwright-specific planner, generator, healer, CLI and MCP behavior      | Accepted 2026-10-16; refresh against upstream revisions when upgrading                     |
| [Playwright and cross-stack functional/NFR integrations](playwright-cross-stack-integrations.md) | Playwright combinations with performance, tracing, security and MCP tools | Accepted 2026-10-16; verify pinned tool versions before adoption                           |
| [Quality engineering inside an AI-DLC workflow](aidlc-quality-engineering.md)                    | AI-DLC 2.x workflows with the keystone-qe plugin                          | Accepted 2026-10-17; refresh when AI-DLC changes test strategy, posture or sensor contract |
