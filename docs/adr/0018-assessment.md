# 0018 — Assessment reads the client's ecosystem, scores it and seeds the framework

- Status: accepted (owner direction: the client journey starts with an assessment, 2026-10-11; plan 0.10.0)
- Date: 2026-10-12
- Cards: #489, #569 · Extends: ADR 0011 (deterministic by default), ADR 0015 (client delivery), ADR 0017 (open-source options)

## Context

Every engagement starts by understanding where the client is: their tickets, their code, their tests and tools, their pipelines and their environments. Until now this was an interview and a spreadsheet (docs/engagement/assessment.md). The product journey asks for an assessment that is repeatable, cheap to run, honest about what it could not see, and that feeds straight into the client's framework.

## Decision

1. **`npx keystone assess` runs in the client's house, read-only.** It reads repositories on disk (manifests, specs, CI and infrastructure files, test files) and, when the client has enabled a tracker adapter, their tickets through that adapter. It never writes to the client's systems and sends nothing anywhere.
2. **Deterministic.** Detection is a table of rules (file names, manifest dependencies, file contents); scores are rules over that evidence (ADR 0011). The same repositories always give the same report. An AI summary is possible only through a client-enabled supervised adapter (#279) and never replaces the scores.
3. **Eleven dimensions scored 1–5**, the ones in docs/engagement/assessment.md, each with its evidence. A dimension the evidence cannot judge (team skills, often duplication) is reported as **not assessed** with the question to ask, never guessed.
4. **As-is, to-be and the route.** The to-be is a target score per dimension; the route is the ordered Keystone steps that close each gap, sized (S, M, L) so the effort and cost are visible. Missing integrations (tracker, secrets, notifications, test management, CI gate, observability) come with the exact steps to connect them.
5. **Outputs a person can use:** Markdown, HTML and PDF reports, a JSON record, and a profile seed (`profile.json` draft for `npx keystone client new --from`). Every run is kept, so a re-run shows progress per dimension.
6. **The same detection serves setup.** The guided setup's detect, port and install (#569) reuses the assessment's detectors, so what the report says the client has is what setup builds on.

## Consequences

- An assessment costs minutes, can be repeated every quarter and is comparable over time.
- The report is only as complete as what the client lets it read; it says so in its "not seen" section rather than filling gaps with assumptions.
- New tools are recognised by adding detection rules, the same catalogue discipline as the landscape (ADR 0019).
