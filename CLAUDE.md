# Keystone — project rules

Keystone is reusable test automation IP: one stable core, versioned capability modules and integration adapters, customized per client engagement without changing the core. Goal and context: `README.md`. Architecture: `docs/architecture.md`.

## Authorship (non-negotiable)

- All work in this repository is authored by the repository owner. There is no AI/assistant footprint anywhere.
- Never add AI/assistant attribution: no `Co-Authored-By` trailers, no "Generated with/by" lines, no tool names or links in commit messages, PR titles/descriptions, issues, code comments, docs, changelogs, file headers or generated files.
- Git operations (commit, pull, push, tag, PR) run as the configured git user only. Never pass `--author`, never override `user.name`/`user.email`, never use `--no-verify` to bypass the `commit-msg` hook.
- Code and comments read as the owner wrote them: match the surrounding style; no "as an AI", "I've added", "Claude", "assistant" or similar wording.
- Never commit, push or open a PR unless explicitly asked in the current request.

## Architecture

- Read `docs/architecture.md` before structural changes. Respect layer boundaries (enforced by ESLint).
- Core (`src/core`) is the stable contract — changes must be backward compatible; breaking changes need an ADR in `docs/adr/` and a major `CORE_API_VERSION` bump.
- Core never contains client names, client URLs, client data or engagement-specific logic.
- Capabilities live in `src/modules/<name>`, each with a semver version and lifecycle status (experimental → stable → deprecated → retired). Upgrade by version, replace by `replacedBy`; never delete a module a client still uses without going through `deprecated`.
- Integrations (CI, reporting sinks, notifiers, secrets, AI agents) plug in through the core extension points (`ports`) as adapters in `src/adapters/<kind>/<name>`. Client-specific adapters live in `clients/<name>/adapters`.
- Client work lives in `clients/<name>` and imports only from `@framework`. Nothing under `clients/` is shared IP.

## Workflow

- Before committing: `npm run verify`.
- One concern per commit; conventional prefix (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`), imperative mood.
