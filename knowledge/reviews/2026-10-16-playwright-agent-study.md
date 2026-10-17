# Review: Playwright agents, CLI and MCP

- **Prepared:** 2026-10-16
- **Review status:** Reviewed; Playwright-specific practice accepted and promoted on 2026-10-16
- **Input:** Owner-provided Playwright workflow excerpt, captured in [the intake note](../inbox/2026-10-16-playwright-agent-workflow.md). The original article URL, author, publication date and tool versions were not supplied.
- **Scope:** Verify the excerpt's Playwright agent and browser-tool claims against official GitHub sources and identify possible updates to Keystone guidance. This is not a survey of all functional, NFR or tool stacks.

## Finding

The core workflow is supported by current Playwright documentation: planner, generator and healer agent definitions; a readable plan before test generation; and repair proposals based on rerunning tests and inspecting the UI. The sources also support a qualitative distinction between the Playwright CLI and MCP. They do **not** substantiate the 114K-versus-27K token comparison.

Keystone's human approval, test-intent, assertion-quality and defect-triage principles already cover the reusable workflow. No new rule or skill is needed. The verified Playwright-specific details were promoted to [the best practice](../../best-practices/playwright-agent-workflow.md); unsupported token comparisons remain excluded.

## Claim review

| Claim from the excerpt                                                     | Evidence and assessment                                                                                                                                                                                                                                                                                                                             | Proposed disposition                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Playwright provides Planner, Generator and Healer agents                   | **Verified.** Official documentation describes the three roles and `npx playwright init-agents`; it says definitions should be regenerated when Playwright is updated.                                                                                                                                                                              | Retain as versioned Playwright-specific guidance, not as a new Keystone capability claim.                                                                                                                                                                        |
| Planner creates a human-readable plan before generation                    | **Verified with qualification.** The planner uses a seed test and optional PRD and outputs a Markdown plan. Human approval is Keystone governance, not a Playwright-enforced step.                                                                                                                                                                  | Keep the plan-approval gate in Keystone's reusable agent-supervision skill.                                                                                                                                                                                      |
| Generator creates tests from the plan and checks selectors/assertions live | **Verified.** The official guide describes generating Playwright Test files from the Markdown plan and checking selectors and assertions against the live app.                                                                                                                                                                                      | Keep test intent, assertion review and normal code review as human-owned gates.                                                                                                                                                                                  |
| Healer repairs failures but does not hide product defects                  | **Partly verified.** It reruns failing tests, inspects the current UI, proposes a patch and may return a skipped test if it believes the feature is broken. The tool cannot establish that the product is actually defective or authorize suppressing the test.                                                                                     | Treat every proposed patch or skip as untrusted output. Preserve the failure evidence, classify it through normal triage and require a person to decide. A confirmed defect must follow the client's registered known-failure policy, not an agent-created skip. |
| CLI is leaner and MCP is useful for live exploration                       | **Qualitatively supported by Microsoft Playwright sources.** The CLI project recommends concise CLI/skill workflows for coding agents and describes MCP as useful for persistent state, rich introspection and iterative reasoning. MCP returns structured accessibility snapshots. These are project design claims, not an independent comparison. | Add a Playwright-specific interaction guide. Select by task and verify context/run cost in the target environment rather than making a universal tool recommendation.                                                                                            |
| CLI snapshots are saved to disk instead of entering model context          | **Partly supported.** The CLI exposes snapshots and supports saving them; its documentation describes avoiding the forced loading of verbose page data into the model context. This does not establish that all snapshots are always saved to disk or excluded from context in every client configuration.                                          | Describe only the documented CLI behavior and check the actual client integration.                                                                                                                                                                               |
| 114K tokens over MCP versus 27K over CLI, roughly 4x                       | **Unverified.** No source, model, versions, task, measurement method or reproducible benchmark was included; none was found in the checked official repositories.                                                                                                                                                                                   | Exclude the numbers from rules, skills and best practices unless a reproducible benchmark is supplied and reviewed.                                                                                                                                              |
| Playwright MCP can run arbitrary browser code                              | **Verified safety caveat.** Its README labels `browser_run_code_unsafe` as arbitrary JavaScript and RCE-equivalent, and says to enable it only for trusted MCP clients.                                                                                                                                                                             | Include a scoped security note in any Playwright MCP best practice; do not generalize it as a new QA/QE rule.                                                                                                                                                    |

## Keystone fit

The workflow is within the planned supervised-agent scope, not a new product direction:

- [AGT-2](../../skills/keystone-product/references/srs.md) and [AGT-3](../../skills/keystone-product/references/srs.md) are Missing and tracked by [#518](https://github.com/asirigunarathna/keystone-automation/issues/518).
- [TRC-6](../../skills/keystone-product/references/srs.md) requires the audit trail for agent proposals, approvals and gate decisions; it is Missing and tracked by #518 and #521.
- [AIG-003](../../rules/aig.json) and [AIG-006](../../rules/aig.json) already require human approval, a charter, budget, evidence and normal triage.
- [TQA-001](../../rules/tqa.json), [TQA-002](../../rules/tqa.json), [TQA-004](../../rules/tqa.json), [DEF-002](../../rules/def.json) and [DEF-003](../../rules/def.json) cover meaningful assertions, skipped tests, review, known failures and failure classification.
- [test-agent-supervision](../../skills/test-agent-supervision/SKILL.md) already requires an approved plan, preserved intent, evidence-based repairs and human triage.

No SRS, catalogue or product-direction change is indicated by this evidence.

## Disposition

### Reusable skill

**Disposition: covered; no skill change proposed.** [test-agent-supervision](../../skills/test-agent-supervision/SKILL.md) already requires evidence-based repair, human triage for product defects or uncertain oracles, and says never to skip or suppress a test to make a run green. AIG-003/AIG-006 and DEF-002 provide the governing rules. Repeating these controls in a new proposal would duplicate approved guidance.

### Best practice

**Accepted and promoted** to [best-practices/playwright-agent-workflow.md](../../best-practices/playwright-agent-workflow.md), with:

- State the Playwright version/review date and require refreshing generated agent definitions when Playwright is upgraded.
- Record the documented planner inputs (seed test and optional PRD), plan output, generator output and healer behavior.
- Explain CLI versus MCP by task characteristics; treat context/token-efficiency claims as qualitative until measured locally.
- Include the `browser_run_code_unsafe` trust warning and applicable client setup boundaries.
- Link to the reusable skill and rules rather than duplicating their human-approval or test-quality requirements.

### Rules

**Disposition: covered; no rule change proposed.** TQA-002, DEF-002 and the supervision skill already prevent unexplained or agent-authored skips from hiding failures; the known-failure procedure requires a reviewed, linked defect and keeps the case observable. Do not duplicate these rules in this Playwright-specific study. If a concrete enforcement gap is demonstrated, address it through the existing rule and test-quality gates rather than adding a parallel rule.

## Evidence sources

Sources were checked on 2026-10-16. Commit and Git blob identifiers pin the reviewed versions.

| Source                                                                                                                                           | Reviewed revision                                                                                  | Relevant evidence                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [Playwright Test Agents guide](https://github.com/microsoft/playwright/blob/b07c76ffc3a2520603c54bb6bc69f027daa1c6ee/docs/src/test-agents-js.md) | Commit `b07c76ffc3a2520603c54bb6bc69f027daa1c6ee`; blob `e1a7bc1f04842861cee69a5aa5e3b14ee50a74f5` | Agent roles, `init-agents`, planner seed/PRD, generation and healer behavior |
| [Playwright CLI guide](https://github.com/microsoft/playwright/blob/78ff4260d79b924724bdcc4ccd89e463b8f43b0d/docs/src/getting-started-cli.md)    | Commit `78ff4260d79b924724bdcc4ccd89e463b8f43b0d`; blob `4f1e54f6cc7ada27149dc99e6e4328b977faf896` | CLI for coding agents and interaction workflow                               |
| [Playwright MCP guide](https://github.com/microsoft/playwright/blob/78ff4260d79b924724bdcc4ccd89e463b8f43b0d/docs/src/getting-started-mcp.md)    | Commit `78ff4260d79b924724bdcc4ccd89e463b8f43b0d`; blob `cd911db6d150b25106064dfb28d34a29c8ca8c53` | MCP accessibility snapshots and browser interaction                          |
| [Playwright CLI repository](https://github.com/microsoft/playwright-cli/blob/83368cb3bfc0b2bd8ff8af4ade8e0107461ed421/README.md)                 | Commit `83368cb3bfc0b2bd8ff8af4ade8e0107461ed421`; blob `9595a2d8735726383662102aadd839ab788920e4` | Project's qualitative CLI/MCP positioning and CLI snapshots                  |
| [Playwright MCP repository](https://github.com/microsoft/playwright-mcp/blob/ea00e62b711700733a9eff05b149b48cd3eb1b48/README.md)                 | Commit `ea00e62b711700733a9eff05b149b48cd3eb1b48`; blob `7cecc4144025919587399336dff41b0d3ba366ad` | MCP behavior and `browser_run_code_unsafe` warning                           |

## Limits and next decision

This study verifies only the supplied Playwright material. It does not assess other functional, NFR or tool stacks. The source excerpt is not sufficiently identified to evaluate its author, publication context or original benchmark. The verified Playwright-specific practice is promoted; the unverified benchmark remains excluded. Generic supervision and rule changes were compared with existing guidance and closed as covered.
