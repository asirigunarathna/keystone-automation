# Rules for coding agents — {{CLIENT}} test automation

Agents help write tests here; people decide what runs. Keystone itself never calls a model. These rules apply to any agent (OpenCode, Continue, Goose, Cline, Claude Code, Codex, Copilot …) and to its Playwright planner, generator and healer.

## Read first, narrowly

- Ask Keystone, do not guess: the `keystone` MCP server gives the latest summary, failures with expected and actual, traceability and the tests a trigger would run (`npx keystone agents init --agent <name>` registers it).
- Read `TEST-STRATEGY.md` for the domain's risks and `CONTRIBUTING.md` for the layout. Read summaries (`reports/summary.md`), never raw reports, traces or `node_modules`.

## Write drafts, never finished tests

- New specs are drafts: `domains/<domain>/tests/<web|api>/<case>.draft.spec.ts`. Drafts never run in suites or CI; a person reviews one and renames it to `.spec.ts`.
- Tests call flows (`domains/<domain>/flows`); flows use screens and page objects (`ui/`); only `ui/` holds locators, by role and accessible name or test id, never XPath or position.
- Every case carries a suite tag, `@domain:<domain>`, `@req:<id>` and, in high-risk domains, `@technique:` and `@risk:` tags. Data comes from factories (`shared/data`), never real personal data.
- Credentials come from the secrets chain (`SECRETS.md`), never from code, prompts or files.

## Prove it the cheap way

- Run the one draft: `npx playwright test <file> --project=web-chromium`. Then `npm run lint` and `npm run typecheck`.
- `npx keystone design --client {{CLIENT}}` before proposing a case in a high-risk domain.
- Propose through a pull request; the same lint, tag, design and review gates apply to agent work as to people's.

## Free and local

Open-source agents run with local models through Ollama (`ollama pull qwen2.5-coder`), so authoring help costs nothing and no code leaves the machine. Hosted models are the team's choice and budget.
