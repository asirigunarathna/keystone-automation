# Contributing to this test suite

1. **Branch** from `<client>-dev` (or `dev`): `<kind>/<card>-<slug>`, e.g. `feat/142-checkout-refund`.
2. **Place code by layer:** locators in `domains/<domain>/ui/`, business actions in `flows/`, contracts in `api/`, data in `data/`, cases in `tests/web|api/`. Lint enforces it.
3. **Tag every case:** a suite tag (`@smoke`, `@sanity`, `@regression`, `@e2e`, `@feature:<name>`), plus `@domain`, `@layer`, `@req`, `@tc`, `@op` where they apply ([ADR 0009](adr/0009-tags-suites-and-layers.md)).
4. **Assert outcomes,** never literals; no fixed waits, no focused or skipped tests (lint).
5. **Use test data from factories,** never real personal data ([test-data-policy.md](test-data-policy.md)).
6. **Run locally:** `npm run verify`, then `npm run ks -- run --trigger pre-stage --target container` for anything substantial.
7. **Open a PR** with `Closes #<card>`; the pre-push gate and PR checks must be green; squash-merge.

Known defects go in `known-failures.json` with a bug link and expiry, never as skips. See the [glossary](glossary.md).
