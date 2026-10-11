# Client licences — owner runbook

ADR 0016. The locked Keystone library runs only with a valid client licence: a signed, offline entitlement naming the client, the library range and the expiry. It grants no access to the package or to source, so it is committed in the client's private framework repository as `keystone.licence`.

## Keys

| Key                           | Where                                                                                                | Who        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- | ---------- |
| Private signing key (Ed25519) | outside the repository: the owner's macOS Keychain (`keystone-licence-<kid>`) plus an offline backup | owner only |
| Public keys                   | `licence/public-keys.json`, embedded in every locked build                                           | committed  |

The private key never enters the repository, CI, logs, a ticket or a client artefact. Publishing the library does not need it.

```sh
npm run licence -- keygen --kid k2027a --out ~/.keystone/licence-k2027a.pem
```

## Issue a licence (new client or new contract)

The term is the contract end date, at most 12 months.

```sh
npm run licence -- issue --client acme --range '^0.7.0' --expires 2027-10-09 \
  --key ~/.keystone/licence-k2026a.pem > deliveries/acme/keystone.licence
npm run licence -- verify --file deliveries/acme/keystone.licence
```

The owner's key lives in the macOS Keychain (service `keystone-licence-k2026a`, stored base64) with an offline backup; issue straight from it so the key never touches the disk:

```sh
npm run licence -- issue --client acme --range '^1.0.0' --expires 2027-10-09 \
  --key <(security find-generic-password -s keystone-licence-k2026a -w | base64 -d) > deliveries/acme/keystone.licence
```

Commit the licence with the delivery record; `npm run ks -- delivery build` writes it into the client repository, replacing an older one.

## Renew

Issue a new licence with the new contract end date and deliver it the same way. Clients see a warning in every run from 30 days before expiry; after expiry runs continue for a 14-day grace with a loud warning, then refuse to start.

## Widen the library range

A client moving to a library outside its licensed range (for example `^0.7.0` → `^0.8.0`) needs a new licence with the new range, delivered with the upgrade.

## Revoke

There is no online revocation (no network calls, ADR 0011). Entitlement ends when:

1. the licence expires and is not renewed, and
2. the client repository loses read access to the package (Package settings → Manage Actions access, and any read:packages tokens revoked).

For an immediate stop, remove package access; the installed library keeps working until the licence and grace expire.

## Rotate a signing key

1. `keygen` a new key id; issue every client a licence with it.
2. Release the library with both public keys, deliver the new licences.
3. Once every client is on the new licence, remove the old public key from `licence/public-keys.json` and release again. Old licences stop verifying.

If a private key is exposed: rotate at once, and treat every licence it signed as replaceable on the next release.

## What clients see

- `npx keystone licence`: client, state, expiry. Never the licence itself.
- A refused run: `Keystone licence for acme refused: licence expired on 2027-10-09. Contact your Keystone contact…`

## CI in the Keystone repository

CI's client framework check builds the locked library with a throwaway key (`npm run licence -- test-key`, `build:runtime --test-public-key`), proves a licensed client runs, and proves an unlicensed one is refused by the CLI and the runner. The publish workflow never passes a test key.
