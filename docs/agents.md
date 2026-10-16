# Connecting AI agents (MCP)

Keystone is deterministic (ADR 0011). Agents connect only when a client wants them, through one MCP server that exposes Keystone's results and commands; the agent never changes how Keystone decides.

## Tools

| Tool                    | Returns                                                                     | Default                                            |
| ----------------------- | --------------------------------------------------------------------------- | -------------------------------------------------- |
| `keystone_summary`      | Latest run summary: counts, API layers, requirements, known failures, amber | on                                                 |
| `keystone_failures`     | Failures with failing step, expected vs actual, error and trace path        | on                                                 |
| `keystone_traceability` | Requirement → cases → outcome                                               | on                                                 |
| `keystone_list_tests`   | Cases a client and trigger would run, without running them                  | on                                                 |
| `keystone_run`          | Runs a run-policy trigger locally or in the container, then the summary     | **off** — owner sets `KEYSTONE_MCP_ALLOW_RUN=true` |

Responses are capped at 8,000 characters; agents read summaries, never raw reports.

## Register the server

The server is a stdio process: `node scripts/mcp-server.mjs` from the repository root. Every MCP-capable assistant takes the same entry; put it in that assistant's own (untracked or user-level) MCP configuration:

```json
{
  "mcpServers": {
    "keystone": { "command": "node", "args": ["scripts/mcp-server.mjs"] }
  }
}
```

Add `"env": { "KEYSTONE_MCP_ALLOW_RUN": "true" }` only when the owner allows agent-started runs.

## Client teams' agents (#46)

Client repositories connect the team's own coding agent with one command; Keystone still never calls a model (ADR 0011):

```sh
npx keystone agents list                     # open-source agents first, with their licence
npx keystone agents init --agent opencode    # or continue, goose, cline, claude, codex, copilot, vscode
```

- Registers Keystone's read-only MCP server (`npx keystone mcp`) in the agent's project configuration, merged with what is there; agents with user-level configuration get the exact entry to add.
- Adds Playwright's planner, generator and healer agents (`npx playwright init-agents --loop=…`) for the agents Playwright supports.
- `AGENTS.md` in every client repository sets the rules: read through MCP and summaries, write `*.draft.spec.ts` drafts that never run until a person reviews and renames them (the runner ignores drafts), follow the domain layout, tags and data rules, propose through pull requests.
- Free and private by default: open-source agents with local models through Ollama; hosted models are the client's choice (ADR 0017).

## Rules for agent work

- Anything an agent writes is a proposal: a pull request that passes the same format, lint, tag, test-quality and review gates as human work (AIG-003).
- Agents follow `AGENTS.md`: read narrowly, read summaries, run the smallest scope, never start a `proposed` card.
- Model, budget and audit for AI features live behind the supervised AI gateway (#279), not in Keystone's core.

## Skills

`skills/<name>/SKILL.md` packages Keystone practice in the [Agent Skills](https://agentskills.io/specification) format. `name` matches the directory; Keystone-specific version and trust (`draft` → `reviewed` → `trusted`) are string values under frontmatter `metadata`. The skill tells an agent when to use the guidance; `references/` carries longer supporting material without duplicating the canonical docs.

The [skills index](../skills/README.md) maps skills to their sources of truth and generated PDF references. Markdown, code and JSON remain authoritative; PDFs are generated for people. Each skill has an adjacent `evals.json`; `npm run verify` checks that referenced commands, rules, files and exports still exist and that worked examples pass the gates. Use `node scripts/skills.mjs list` to see available skills and `node scripts/skills.mjs eval` to validate them.
