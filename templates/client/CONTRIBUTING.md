# Contributing — {{CLIENT}} test automation

1. **Branch** from the default branch: `<kind>/<ticket>-<slug>`, for example `feat/142-checkout-refund`.
2. **Place code by layer:** locators only in `domains/<domain>/ui/`; tests call flows, never ui objects; flows use ui objects and API clients.
3. **Find elements by what users see:** role, label or test id; no XPath or positional CSS.
4. **Tag every case:**
   - a suite: `@smoke`, `@sanity`, `@regression`, `@e2e` or `@feature:<name>`
   - where they apply: `@domain:<name>`, `@layer:L0`–`L4`, `@req:<id>`, `@ac:<req>/AC-<n>` (the acceptance criterion it verifies), `@tc:<id>`, `@op:<operationId>`
   - in high-risk domains: `@technique:<name>` (for example `boundary-value`, `decision-table`, `state-transition`, `error-guessing`) and `@risk:<id>` from the strategy's risk register
5. **Assert outcomes from an independent oracle** (the specification, a contract, a reference value), never the system's own output or a literal; no fixed waits; no focused or skipped tests.
6. **Use generated test data** from the data factories; never real personal or card data.
7. **Check what the system stored** where the journey's result lives in a database: `(await db('orders')).query('SELECT status FROM orders WHERE id = $1', [id])`, with the source enabled under a data-source adapter (`postgres`, `mysql`, `mongodb`) and its connection URL in the secrets chain. Sessions are read-only; poll with `expect.poll` when the system writes asynchronously.
8. **Known defects** go in `known-failures.json` with a bug link, reviewer and expiry; never as skips. Flaky cases get `@quarantine` and a ticket, and are fixed or deleted within two weeks.
9. **Before you push:** `npm run verify` and `npx keystone design --client {{CLIENT}}`. Open a pull request that names its ticket; it merges when its checks are green.
