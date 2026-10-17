---
name: test-agent-supervision
description: Supervise an agent that explores an application, plans tests, generates automation, or repairs failing tests while preserving human-owned test intent and review.
metadata:
  version: '1.0.0'
  trust: draft
  category: test-engineering
---

# Supervise test agents

Use this workflow with any coding agent and test stack. A tool may introduce a technique; use a skill when the method transfers to other tools. Keep context-exclusive setup or behaviour in the reviewed [best-practices library](../../best-practices/README.md), not in this reusable workflow.

## Workflow

1. **Establish intent.** Read the requirement, acceptance criteria, and relevant client test strategy. Identify the behaviour and oracle that a test must prove; do not let the agent invent product intent.
2. **Plan before generation.** Ask the agent to explore within an explicit scope and return a concise plan: journey, preconditions, expected outcomes, risks, and evidence. Have a person approve or correct test intent before the agent generates tests.
3. **Generate within the approved plan.** Use the project's chosen framework and authoring workflow. Do not let the agent add unrelated coverage, change product behaviour, or weaken an assertion to obtain a passing result.
4. **Repair from evidence.** On failure, inspect the summary and failing step first. The agent may propose a minimal locator, synchronization, or test-code repair only when run evidence supports it. A product defect, changed requirement, or uncertain oracle goes to a person; never skip or suppress a test to make the run green.
5. **Choose the interaction surface by task.** Use the selected tool's command interface for repeatable runs and saved artifacts; use its live browser/tool interface when current application state is necessary to explore or diagnose. Keep tool-specific instructions in reviewed best-practice references.
6. **Review and verify.** Inspect the diff, assertions, and evidence; run the focused test, then the repository's required gates. Submit changes through normal review and CI. Record unresolved failures and the next action.

## Keystone references

- Agent proposals, human review, and evidence: `AIG-003`, `AIG-006`.
- Test intent and assertion quality: `TQA-001`, `TQA-004`.
- Locators and synchronization: `AUT-002`, `AUT-004`.
- Known failures and triage: `DEF-002`, [author-case](../author-case/SKILL.md), and [triage-failure](../triage-failure/SKILL.md).
- For Playwright MCP and its cross-stack boundaries, see [Playwright cross-stack integrations](../../best-practices/playwright-cross-stack-integrations.md).

This skill is a reusable procedure, not a new rule source. The referenced rules remain authoritative.
