# acme deliveries

## v1.0.0 — 2026-10-10

Keystone 0.6.0 · packs: accessibility-lens, api-contract, api-functional, api-workflows, render-lens, security-baseline, web-journeys

Dress rehearsal: first delivery on @keystone/runtime 0.6.0 (QA engine, profile plan, client lint, GitHub Actions gates).

## v1.1.0 — 2026-10-10

Keystone 0.6.1 · packs: accessibility-lens, api-contract, api-functional, api-workflows, render-lens, security-baseline, web-journeys

Library upgrade to @keystone/runtime 0.6.1: design check reports findings on a delivery with no tests yet (#419), release gate never GO without executed cases (#421).

## v1.2.0 — 2026-10-10

Keystone 0.6.2 · packs: accessibility-lens, api-contract, api-functional, api-workflows, render-lens, security-baseline, web-journeys

Library 0.6.2; assessment corrected: the shop has no guest checkout (journey removed); systems run from compose/sut.yaml as environment local (Juice Shop, Swagger Petstore); testers finished every pack.

## v1.3.0 — 2026-10-11

Keystone 0.8.1 · packs: accessibility-lens, api-contract, api-functional, api-workflows, render-lens, security-baseline, web-journeys

acme-forge portfolio on Keystone 0.8.1: forge-shop-web, forge-orders-api and Forge (Gitea) forge-web, forge-api, forge-mobile (held) from one framework (#472); repo renamed keystone-acme; Swagger 2.0 layers, mail, database checks; per-run credentials, no npx in CI, SonarQube gate green; 97 cases pass; defects ACME-6..8 (Forge).
