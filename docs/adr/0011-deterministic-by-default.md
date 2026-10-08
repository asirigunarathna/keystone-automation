# 0011 — Deterministic by default; AI only as a supervised client opt-in

- Status: accepted
- Date: 2026-10-08

## Context

Keystone encodes the owner's decade of QA, QE and delivery engineering: layered testing, contracts as the source of truth, risk-based selection, lean execution and traceable evidence. Clients buy that judgement and its predictability. A framework whose behaviour depends on a model's output is neither repeatable nor auditable, costs per run, and can leak data. Some clients nevertheless want their own AI agents to work with the framework.

## Decision

1. **Deterministic core.** Scaffolding, generation (from OpenAPI, page definitions, templates), selection, classification, gates and reporting are scripts and rules: the same input always gives the same output. No model is called by core, modules, generators, CI or gates.
2. **AI is an adapter, off by default.** Any AI capability (agent access via MCP, assisted authoring, AI payloads, AI triage) lives behind a port in `src/adapters`, is disabled unless the client's config enables it, and is chosen because the client asked for it.
3. **Supervised by Keystone.** When enabled, AI runs under Keystone's rules:
   - read-only by default; anything it writes is a proposal (a PR or a draft) that a person approves, and it passes the same lint, tag, test-quality and review gates as human work;
   - a token and cost budget per client, with the model, input size and cost of every call recorded;
   - personal data redacted before anything leaves the machine; no client data used for training;
   - a deterministic fallback always exists, so turning AI off never breaks a run.
4. **Agents operate Keystone; they do not replace it.** Agents use Keystone's commands and summaries (the run CLI, `summary.json`, MCP tools); the framework's behaviour and verdicts stay deterministic.

## Consequences

- Every capability card is implemented deterministically first; an AI variant, when a client needs it, is a separate optional adapter card.
- Generated artefacts are reproducible and reviewable; results never depend on a model's mood.
- Clients without AI policies, or with strict data rules, can use all of Keystone.
