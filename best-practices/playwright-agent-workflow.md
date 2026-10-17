# Playwright test-agent, CLI and MCP workflow

- **Status:** Reviewed and accepted for Keystone's internal best-practices library
- **Reviewed:** 2026-10-16
- **Scope:** Playwright Test agents, Playwright CLI, and Playwright MCP; revalidate against upstream documentation when upgrading these tools
- **Owner decision:** The owner authorized completion of the knowledge cleanup and promotion of this verified, scoped practice on 2026-10-16.

## Context

Playwright's planner, generator and healer agents, CLI, and MCP have behaviors specific to their interfaces. This guidance records those details without duplicating Keystone's cross-tool test-intent, human-approval, assertion-quality, repair, or triage requirements.

## Practice

1. Review the generated planner output before asking a generator to create tests. The documented planner can use a seed test and optional product requirements document and writes a Markdown plan. A generated plan does not establish the product oracle; confirm the requirement, expected behavior, preconditions, and assertions using the [test-agent supervision workflow](../skills/test-agent-supervision/SKILL.md).
2. Treat generated tests and healer patches as proposals. The healer can rerun a failure, inspect the current UI, suggest a patch, or suggest skipping a test. A skip is not evidence that a feature is defective and is never authorized by the tool. Preserve failure evidence and apply Keystone's existing review and failure-triage rules; do not duplicate them here.
3. Choose CLI or MCP based on the job. Prefer the CLI for repeatable command-oriented work and saved artifacts. Use MCP when persistent browser state, structured accessibility snapshots, or iterative live inspection is needed. CLI documentation describes saving snapshots and avoiding forced transfer of verbose page data into the model context; confirm the behavior of the actual client integration instead of assuming every snapshot is persisted or excluded.
4. Do not rely on unverified context- or token-efficiency ratios. Measure the same task, model, tool versions, and client configuration locally before making a quantitative comparison.
5. Treat Playwright MCP's `browser_run_code_unsafe` as arbitrary JavaScript execution with the project's documented RCE-equivalent risk. Enable it only for a trusted MCP client and only when needed; otherwise use the narrower browser tools.
6. Refresh generated Playwright agent definitions when upgrading Playwright, then review the resulting instructions and run the project's normal validation.

## Evidence

The following upstream revisions were checked on 2026-10-16. Their commit IDs pin the reviewed content; they are not claims that upstream behavior remains unchanged.

| Source                                                                                                                                           | Reviewed revision                          | Supports                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| [Playwright Test Agents guide](https://github.com/microsoft/playwright/blob/b07c76ffc3a2520603c54bb6bc69f027daa1c6ee/docs/src/test-agents-js.md) | `b07c76ffc3a2520603c54bb6bc69f027daa1c6ee` | Agent roles, planner inputs and output, generation, healer behavior, and regeneration on upgrade |
| [Playwright CLI guide](https://github.com/microsoft/playwright/blob/78ff4260d79b924724bdcc4ccd89e463b8f43b0d/docs/src/getting-started-cli.md)    | `78ff4260d79b924724bdcc4ccd89e463b8f43b0d` | CLI interaction and snapshot behavior                                                            |
| [Playwright MCP guide](https://github.com/microsoft/playwright/blob/78ff4260d79b924724bdcc4ccd89e463b8f43b0d/docs/src/getting-started-mcp.md)    | `78ff4260d79b924724bdcc4ccd89e463b8f43b0d` | MCP interaction and structured accessibility snapshots                                           |
| [Playwright CLI repository](https://github.com/microsoft/playwright-cli/blob/83368cb3bfc0b2bd8ff8af4ade8e0107461ed421/README.md)                 | `83368cb3bfc0b2bd8ff8af4ade8e0107461ed421` | Project's qualitative CLI/MCP positioning and saved snapshots                                    |
| [Playwright MCP repository](https://github.com/microsoft/playwright-mcp/blob/ea00e62b711700733a9eff05b149b48cd3eb1b48/README.md)                 | `ea00e62b711700733a9eff05b149b48cd3eb1b48` | MCP behavior and unsafe arbitrary-code warning                                                   |

## Keystone links

- Reusable oversight: [test-agent supervision](../skills/test-agent-supervision/SKILL.md)
- Governing QA/QE rules: `AIG-003`, `AIG-006`, `TQA-001`, `TQA-002`, `TQA-004`, `DEF-002`, and `DEF-003`
- Product scope: AGT-2, AGT-3 and TRC-6 remain planned requirements; this practice adds no capability claim or product requirement.
