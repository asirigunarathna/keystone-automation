# 0024 — Keystone AI-DLC: a QA/QE-first, test-driven distribution on the open core

- Status: accepted (owner direction, 2026-10-17)
- Date: 2026-10-17
- Card: #622 · Amends: ADR 0023 (sensor invocation, scope) · Extends: ADR 0011, ADR 0019, ADR 0022

## Context

The owner asked for Keystone's own AI-DLC product: QA/QE first, test-driven, productivity focused,
and free to run any model on any harness, cloud or local server. A full read of
awslabs/aidlc-workflows v2.11.1-preview (README, roadmap, architecture, plane architecture, the
Harness Engineer Guide, plugin mechanism, sensor system, the `test-pro` reference plugin, scopes,
workflow profiles, quality agent, model choice and the opencode harness) settled three facts:

1. A plugin can ship **stages, agents, scopes, methodology knowledge, sensors with their worker
   scripts, doctor checks**, contributions to core stages and core personas, and can put core
   stages under its own scope (`adds.scopes`). It is composed per install, works on all seven
   harnesses (Claude Code, Kiro CLI, Kiro IDE, Codex CLI, Cursor, opencode, GitHub Copilot) and
   never edits core. Method files (`memory/`) and `when:` predicates are not yet supported.
2. A sensor runs **only as a worker in the harness tools folder** (`aidlc-sensor-<id>.ts`, called
   with `--stage` and `--output-path`). A worker that cannot start, or exits non-zero, is recorded
   as a pass with a note. `fire_on: gate` sensors with `default_severity: blocking` stop the stage
   gate until fixed or overridden by a logged human decision. ADR 0023's sensors named
   `npx keystone aidlc-sensor <id>` as their command; AI-DLC would have recorded them as passes
   without evaluating anything.
3. Model and provider belong to the harness. AI-DLC's settings choose effort per agent and per
   group; the session model (any provider the harness supports, local servers included through
   opencode) drives every agent.

## Decision

1. **Keystone AI-DLC is the open AI-DLC core plus the full `keystone-qe` plugin, not a fork.** The
   core stays upstream (MIT-0), so the product takes every upstream fix and harness; Keystone owns
   the quality layer.
2. **The plugin is QA/QE first and test-driven:**
   - scope `keystone-qe-tdd`: reverse engineering (existing code), requirements, user stories,
     **test design with failing acceptance tests**, code generation, build and test, CI pipeline;
   - stage `keystone-qe-test-design` (end of Inception, also on `feature`, `enterprise`, `mvp`,
     `classic`): criteria made decidable, techniques by risk, a test plan, and failing tests in the
     project's Keystone framework before any code is generated; Code Generation consumes them and
     may not weaken them;
   - agent `keystone-qe-test-architect-agent` with methodology knowledge, and a mandatory
     instruction in the core Quality agent that Keystone is the project's test engine;
   - QA/QE steps in 14 core stages (ADR 0023) and the scope on the six it routes.
3. **Sensors are workers that run the project's own Keystone.** Each worker calls
   `node_modules/.bin/keystone aidlc-sensor <id>`; the verdict comes from the same deterministic
   checks as the team's CI (ADR 0011), and the sealed runtime keeps the logic (ADR 0022). Without
   Keystone the worker exits 127 and AI-DLC records the check as unavailable. All five fire at the
   gate; **the release gate is blocking**: NO-GO stops Build and Test and Deployment.
4. **`npx keystone aidlc init --harness <h> [--posture tdd]`** writes the plugin, builds it for the
   harness and composes it with the `aidlc` command; `--posture tdd` records TDD under
   `## Testing Posture` in the active space's `team.md` only where the team has affirmed none.
5. **Any model, any place.** The plugin pins no model. Teams choose the harness and its provider:
   cloud APIs, their own cloud accounts, or a local model server in a container (for example
   opencode with an OpenAI-compatible local endpoint); the plugin README carries the recipes.

## Consequences

- Proven in a container against a fresh AI-DLC build: the plugin validates, composes cleanly and
  idempotently on Claude Code, Cursor and opencode, the `keystone-qe-tdd` route compiles, every
  sensor fires with real findings, and the doctor check passes.
- Supersedes ADR 0023 decision 2's sensor invocation and its "no scope of its own".
- When AI-DLC ships plugin `memory/` contributions, the TDD posture moves from `init` into the plugin.
