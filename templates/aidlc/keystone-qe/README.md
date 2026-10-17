# keystone-qe — Keystone QA/QE for AI-DLC

Keystone in control of quality at every stage of the open AI-DLC workflow
([awslabs/aidlc-workflows](https://github.com/awslabs/aidlc-workflows), MIT-0), on the coding agent
your team already uses and with whatever model it runs.

## What it adds

| Surface                                  | What                                                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope `keystone-qe-tdd`                  | test-driven route: reverse engineering (existing code) → requirements → user stories → **test design with failing acceptance tests** → code generation → build and test → CI pipeline |
| Stage `keystone-qe-test-design`          | criteria made decidable, techniques by risk, a test plan, and failing tests in your Keystone framework before code is generated (also on `feature`, `enterprise`, `mvp`, `classic`)   |
| Agent `keystone-qe-test-architect-agent` | test design and traceability; the core Quality agent is told Keystone is the project's test engine                                                                                    |
| QA/QE steps                              | in 14 core stages, from workspace detection to feedback and optimisation                                                                                                              |
| Sensors (gate)                           | testability, traceability, test design, performance (advisory) and **release gate (blocking: NO-GO stops the gate)**, each running your project's own Keystone                        |
| Doctor                                   | `/aidlc --doctor` checks Keystone is installed and the plugin is composed                                                                                                             |

## Install

Prerequisites: AI-DLC configured for your harness (`aidlc config --harness <name>`), and the
project's dependencies installed (`npm install`), which include the Keystone runtime.

```bash
npx keystone aidlc init --harness <claude|kiro|kiro-ide|codex|cursor|opencode|copilot> --posture tdd
```

This writes the plugin to `aidlc-plugins/keystone-qe`, builds it for the harness, composes it into
the project, and (with `--posture tdd`) records TDD as the team's Testing Posture where none is
affirmed. Teams on Claude Code or Codex can instead publish the built plugin
(`aidlc plugin build aidlc-plugins/keystone-qe <harness>`) to their own marketplace and install it
with the host's plugin commands. After an AI-DLC upgrade, run `aidlc engine plugin sync`.

## Use

```text
/aidlc keystone-qe-tdd Add refunds to the checkout API
/aidlc feature Build the loyalty points service      # the same QA/QE controls on the full route
```

## Models: any provider, cloud or local

AI-DLC leaves the model to the harness; this plugin pins none. Choose per team:

- **Cloud**: the harness's own providers (Anthropic, OpenAI, Google, Amazon Bedrock, Azure, others
  the harness supports), with your keys or your cloud account.
- **Your own servers**: any OpenAI-compatible endpoint you host (vLLM, Ollama, LM Studio, a gateway).
- **A local model server in a container**, for example with opencode:

  ```bash
  docker run -d --name keystone-models -p 11434:11434 -v keystone-models:/root/.ollama ollama/ollama:0.12.6
  docker exec keystone-models ollama pull <a capable coding model>
  ```

  and in `opencode.json`:

  ```json
  {
    "provider": {
      "local": {
        "npm": "@ai-sdk/openai-compatible",
        "name": "Local models",
        "options": { "baseURL": "http://localhost:11434/v1" },
        "models": { "<model>": { "name": "<model>" } }
      }
    },
    "model": "local/<model>"
  }
  ```

AI-DLC runs long, gated workflows and works best with capable reasoning models; a small local model
may need the lighter routes (`keystone-qe-tdd`, `express`) and lower effort. Containers on macOS run
models on the CPU only; a native model server on the host is much faster there. Effort per agent is
set with `aidlc config models`.

## Keystone stays deterministic

Every sensor verdict comes from Keystone's deterministic checks, the same ones your CI runs; no
model decides a gate. A project without Keystone gets "unavailable" from each sensor, never a false
pass.
