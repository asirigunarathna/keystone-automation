# 0023 — Keystone as the QA/QE plugin of AI-DLC

- Status: accepted (owner direction, 2026-10-17); sensor invocation and scope amended by ADR 0024
- Date: 2026-10-17
- Card: #607 · Extends: ADR 0011 (deterministic by default), ADR 0019 (tools are peers), ADR 0022 (sealed IP)

## Context

The owner wants Keystone to control the QA/QE perspective of a full AI-driven development lifecycle
— requirements, design, code, build and test, release, operation — as a fully customisable offer
with no tie to a cloud or vendor, running in local containers, hybrid or any cloud.

Two open sources were assessed. **awslabs/aidlc-workflows** (MIT-0, v2.11.0) is a gated AI-DLC
methodology that runs inside the coding agent the team already uses (Claude Code, Kiro, Codex,
Cursor, opencode, Copilot); it has five phases and 33 stages, a Quality agent, deterministic
sensors and a plugin mechanism (new stages, contributions to core stages, sensors, scopes) that
never edits core. **aws-samples/sample-collaborative-ai-dlc** (MIT-0) orchestrates agents in AWS
(Neptune, Bedrock AgentCore, Cognito, Lambda); its patterns — intent lifecycle, typed traceability
graph, human gates, deterministic sensors beside reviewers — are useful, its stack is AWS-bound.

## Decision

1. **Keystone ships an AI-DLC plugin, `keystone-qe`.** It contributes Keystone's QA/QE steps to 14
   core stages across all phases (workspace detection, requirements analysis, user stories, contract
   design, functional design, NFR requirements, code generation, build and test, CI pipeline,
   deployment, observability, performance validation, incident response, feedback and
   optimisation), no scope of its own (it applies under whichever AI-DLC scope the team chooses), and five deterministic sensors: testability, traceability,
   test design, release gate, performance.
2. **Sensors call Keystone, Keystone stays sealed.** Each sensor is `npx keystone aidlc-sensor <id>`;
   its logic runs in the licensed runtime (ADR 0022). The plugin's text is procedure only — which
   Keystone step to take and what evidence to produce — never rule text.
3. **Deterministic and vendor-neutral.** Keystone calls no model (ADR 0011): the agents belong to the
   team's own harness and choice. No step assumes a cloud: CI templates cover GitHub, GitLab, Azure
   DevOps, Jenkins and Gitea; execution is local containers, the team's runners or hosted
   (`KEYSTONE_RUNNER`); observability is OpenTelemetry into the team's platform.
4. **Control is the client's choice.** AI-DLC sensors are advisory today; Keystone's gate in the
   client's CI remains the blocking authority, so a client can run AI-DLC with Keystone advisory,
   Keystone blocking at build and test, or Keystone at every stage.
5. **The collaborative sample is a source of patterns, not a dependency.**

## Consequences

- `npx keystone aidlc init` writes the plugin into a client's repository; the team composes it into
  their AI-DLC install. The plugin tracks AI-DLC's plugin format; a new AI-DLC release is a review.
- Contributions anchor on core step numbers (`after-step:<n>`), so an AI-DLC release that renumbers
  steps needs the plugin re-anchored; a test pins the core stage slugs.
- Keystone's existing capabilities (assessment, adoption, guided setup, API layers, design check,
  requirement ledger, manual plan, trace chain, gate, performance parity, deploy verification,
  evidence center) become stage steps of AI-DLC without new runtime surface beyond the sensor CLI.

## Validation

AI-DLC's own tooling (v2.11.0, in a container): `aidlc-plugin-validate` reports the plugin VALID;
`aidlc-plugin-test` composes it CLEAN into Claude Code, Cursor and OpenCode installs. A Codex install
built the same way fails for AI-DLC's own reference plugin too (`.codex/skills` absent), so that
result says nothing about keystone-qe. The compose test found what the validator did not: sensors
must live in `aidlc-<id>.md` files to be discovered.
