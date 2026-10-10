# 0016 — Locked library and client licences

- Status: accepted (decisions by the owner, 2026-10-10)
- Date: 2026-10-10
- Card: #378 · Extends: ADR 0015 (client delivery), ADR 0011 (deterministic by default)

## Context

The Keystone library (`@keystone/runtime`) is the IP every client framework depends on. Today it ships as readable compiled JavaScript from a private registry; access to the package is the only control. The product strategy (section 5) sets the direction: clients run the library without being able to read, rebuild or pass it on, protected in layers — distribution, access, legal, a locked build, a runtime entitlement and a token lifecycle.

Two facts bound the design:

- **Code that runs on a client's machine can always be inspected.** A locked build and an entitlement check raise the cost of copying; the licence and the contract make copying unlawful. Clients and contracts say "protected", never "cannot be decompiled".
- **Client CI must keep working offline and without new secrets.** The Acme rehearsal (#83) removed stored secrets from client CI (package access through the repository's built-in token); the entitlement must not bring them back.

A spike (2026-10-10) bundled and minified, and separately heavily obfuscated (control-flow flattening, RC4 string arrays), a library defining Playwright fixtures. Both kept fixtures working — Playwright resolves `async ({ greeting: e }, t)` — and both leave fixture names visible, because they are public API. Heavy obfuscation cost about 35% more load time in the micro-benchmark and made stack traces unusable.

## Decision

### 1. A signed, offline licence per client

A licence is a signed entitlement, not a credential:

```text
keystone-licence-v1.<base64url(payload)>.<base64url(Ed25519 signature)>
payload: { v: 1, kid, client, range, issued, expires }
```

- `range` is the library version range the client may run (for example `^0.6.0`); `expires` is a date.
- It is verified **offline** with Ed25519 public keys embedded in the locked build, using `node:crypto` only: no network call, no telemetry, no model call (ADR 0011).
- It grants no access to the package or to source; copying it is useless without the private package, and expiry bounds misuse.

### 2. The licence is a committed file in the client repository

`keystone.licence` sits in the client's private framework repository and is read at run start; `KEYSTONE_LICENCE` (the token text) overrides it. Nothing is configured in client CI or on laptops. `ks delivery build` writes the licence recorded in `deliveries/<client>/keystone.licence`.

### 3. Warn, then stop

| When                                                                                 | Behaviour                                 |
| ------------------------------------------------------------------------------------ | ----------------------------------------- |
| more than 30 days before expiry                                                      | silent                                    |
| 30 days before expiry                                                                | every run warns, naming client and expiry |
| expired, within 14 days                                                              | runs continue with a loud warning (grace) |
| expired more than 14 days, invalid signature, wrong library version, missing licence | the run refuses to start                  |

Messages name the client, the expiry and the reason, and never print the licence.

### 4. Term: the contract term, at most 12 months

Licences are issued to the contract end date, capped at 12 months, and renewed with the contract. Entitlement ends when a licence expires and package access is removed.

### 5. Enforcement points

- **Runner:** `defineKeystoneConfig` checks the licence once, at run start, before any test is collected. Tests never call it.
- **CLI:** `npx keystone <tool>` checks it before dispatching; `npx keystone licence` shows the status without failing.
- **Only in the locked build.** The Keystone repository and its proving ground run from source with no licence; the check is switched on by build metadata the runtime build writes.

The verifier is an additive core export (`verifyLicence`, core 1.14.0): the core contract stays backward compatible.

### 6. Locked build: bundle and minify, no source maps

The runtime build minifies every emitted JavaScript file (local names mangled, whitespace removed), keeps function names so client stack traces stay supportable, and ships no source maps and no TypeScript sources. Type declarations stay: they describe the public API clients compile against. Heavy obfuscation is not used: its cost in support and speed outweighs the extra deterrent, which the licence and the contract provide.

### 7. Keys and lifecycle

- The owner holds the Ed25519 private signing key outside the repository (a password manager or vault). It never enters the repository, CI, logs or a client artefact.
- Public keys live in `licence/public-keys.json` with a key id (`kid`); the build embeds them. Rotating a key means a new `kid`, re-issued licences and a library release that drops the old key.
- Issue, renew, rotate and revoke follow the runbook in `docs/licence.md`, using `npm run licence -- keygen | issue | verify` in the Keystone repository.

### 8. Activation: with 1.0.0

The lock ships with the Distribution milestone (1.0.0), not before (owner decision, 2026-10-10). Until then `package.json` `keystoneRuntime.locked` is `false` and published builds stay unlocked; CI builds with `--lock` and a throwaway key so the locked path stays proven. The 1.0.0 release flips the switch and delivers each client a licence with the upgrade.

## Consequences

- Client runs depend on a valid licence: an expired or missing licence stops a client's pipeline after the grace period. Renewals are part of the contract calendar.
- The locked build is harder to read but still inspectable; the strategy and contracts keep saying "protected".
- Licence enforcement is a breaking change for clients on the 0.x line: it ships as a minor version with release notes and a licence file in the same delivery.
- Debugging a client issue relies on readable function names and the summary rather than source maps.

## Alternatives considered

- **Licence as a CI secret.** Harder to copy with the repository, but every client CI, laptop and rotation needs one more secret; rejected (SEC-005, rehearsal finding).
- **Online licence server.** Supports instant revocation, but breaks offline and air-gapped clients and adds telemetry; rejected (ADR 0011, strategy 5.3).
- **Heavy obfuscation.** Larger and slower library and unusable stack traces for little extra protection; rejected.
- **Hard stop at expiry.** Strongest lever, but a renewal one day late would block a client's release; rejected in favour of a 14-day grace.
