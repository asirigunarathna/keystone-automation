# 0020 — Keystone internal knowledge library and governed learning

- Status: accepted (owner direction, 2026-10-16); §6 client projection amended by ADR 0022
- Date: 2026-10-16
- Card: #591 · Extends: ADR 0011 (deterministic by default), ADR 0015 (client delivery)

## Context

Keystone's product knowledge, deterministic rules, catalogues and agent procedures have grown in separate repository areas. Agents need focused, on-demand workflows, while the generator, validators, reports and PDFs must continue to consume one authoritative source without copying content. Keystone also needs to learn from source material without drifting from its value proposition, objectives, strategy or plan.

## Decision

1. **Keystone's knowledge library has distinct, linked homes.** `rules/` holds sourced QA/QE rules of thumb grounded in testing practice and its books/standards. `best-practices/` holds reviewed recommendations exclusive to a specific tool, stack or domain that do not transfer to another context. `skills/` holds reusable agent workflows and methods; a method can be captured by one tool and still belong in a skill when it applies across tools. Skills link to rules and best practices rather than copying their normative or tool-specific content. The product skill owns the canonical product references.
2. **Knowledge has one owner and one source.** A deterministic rule stays structured rule data and is interpreted by code. Rules cite relevant standards and may link to structured KPI definitions. `catalogue/` holds structured factual registries and mappings (tools, capabilities, integrations, standards and KPIs) consumed by generators and reports; a selection heuristic is not merely a fact and must be classified as a rule or best practice. Generated docs, indexes, reports and PDFs are derived views.
3. **Product governance remains explicit.** Vision, value proposition, objectives, strategy, requirements, gap analysis and plan are canonical Markdown references in the internal library. `docs/product/` and its versioned book are generated from these sources. Product direction remains owner-controlled.
4. **Learning is governed, not self-promoting.** Intake records provenance and capture outcome, extracts claim-level candidates, checks source quality/freshness, product direction, maturity, plan and existing overlaps, then proposes a destination: QA/QE rule, tool/stack-exclusive best practice, reusable skill, product decision, factual catalogue record, implementation card, duplicate/reject or needs evidence. A lexical match is not a disposition. The owner approves, rejects, defers or marks a candidate duplicate before canonical promotion. A finding that requires a direction change is a decision request, not an automatic edit.
5. **Maturity and novelty are distinct.** Stable QA/QE principles may mature in the library; changing tools, stacks, APIs and recurring defects require dated, versioned, cited evidence. Issue rankings (including "top 10" or "top 50") must identify the tool/version/population and source; unsupported rankings are not presented as facts.
6. **Internal IP stays internal.** Skills, knowledge-intake sources, generator implementation, packs, catalogues and signing keys are never copied into client scaffolds. The licensed runtime includes versioned rule data as defined by ADR 0021; client scaffolds expose only selected rule IDs, applicability and rationale.
7. **Migration is incremental and validated.** Move a canonical source only with all consumers updated in the same change. Validators must detect missing/duplicate sources and stale derived views. Keep published PDFs immutable and increment their version when product content changes.

## Consequences

- Product Markdown is being moved into `skills/` and rendered into `docs/product/`; the product book remains a versioned human reference.
- Rule and catalogue loaders, documentation generators, client generators and assessments must be migrated to consume the library's canonical machine-readable data before those sources move.
- Skills are internal to Keystone by default. Skills do not make the deterministic generator agent-dependent and do not weaken owner approval.
- Knowledge intake remains deterministic by default. Model-assisted analysis, if later added, is an opt-in adapter; its outputs remain proposals.
- Client generation tests must prove that internal skills, source material, private keys and unselected client data are absent from delivery artifacts.

## Alternatives considered

- **Skills as the only knowledge category:** rejected because QA/QE rule enforcement and context-exclusive tool practices need distinct, reviewable sources.
- **Copy rules into skill prose:** rejected because an agent interpretation would compete with deterministic enforcement and create conflicting sources.
- **Automatically promote new learning:** rejected because incoming claims may be wrong, outdated or outside Keystone's strategy.
- **Ship internal skills to clients:** rejected because skill text is readable and contains Keystone's internal IP.
