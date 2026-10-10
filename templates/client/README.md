# {{CLIENT}} test automation

Generated from Keystone {{KEYSTONE_VERSION}} for {{CLIENT}}'s needs and wants (see `TEST-STRATEGY.md`). Keystone is a library dependency (`@keystone/runtime`); this repository holds {{CLIENT}}'s tests only.

```sh
npm ci && npx playwright install chromium
npm test                       # all cases; RUN_TRIGGER=pr|stage|nightly selects by the run policy
npx playwright test -g "<case>" # one case; then read reports/summary.md
```

Finish the generated test packs: rename each `.scaffold.ts` to `.spec.ts` once its flow and assertion are real.

Run locally first (cloud CI is for shared gates only): start the systems under test with `npx keystone sut up` when the strategy lists them, and use `npx keystone <tool>` for gate, trends, flaky, failures, defects, KPIs and the design check (`npx keystone` lists them).

New to the suite? Start with [ONBOARDING.md](ONBOARDING.md); then [CONTRIBUTING.md](CONTRIBUTING.md) and [GLOSSARY.md](GLOSSARY.md).
