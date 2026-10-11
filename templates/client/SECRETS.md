# Secrets — {{CLIENT}} test automation

Passwords, tokens and keys used by tests come from the team's password manager or vault, never from code or committed files. The team chose **{{SECRETS}}** (`{{SECRETS_ADAPTER}}`); every option below works the same way, so switching later is a config change, not a test change.

## How it works

Tests, fixtures and Keystone adapters ask for a secret by key, for example `AUTH_ADMIN_PASSWORD`. Keystone asks the secrets adapters enabled in `client.config.ts`, in order, then the environment:

```ts
adapters: {
  onepassword: { options: { map: { AUTH_ADMIN_PASSWORD: 'op://QA/acme-admin/password' } } },
},
```

- **Only mapped keys are fetched.** A test cannot read anything the map does not name.
- **Unmapped keys come from the environment**: CI secrets, or a local `.env.<env>` that git ignores.
- Each key is read once per run. Values are never logged, and errors name the key, never the value.
- Run `npx keystone pii` before committing: no real personal data in the repository.

## Choose and set up a provider

| Provider                    | Adapter               | Reference                                       | On a laptop                       | In CI (GitHub Actions)                                                          |
| --------------------------- | --------------------- | ----------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| 1Password                   | `onepassword`         | `op://<vault>/<item>/<field>`                   | `op` CLI, signed in by the app    | service account scoped to one vault: `OP_SERVICE_ACCOUNT_TOKEN`                 |
| Bitwarden Secrets Manager   | `bitwarden`           | `<secret id>` or `<secret id>#<json field>`     | `bws` CLI with `BWS_ACCESS_TOKEN` | `bitwarden/sm-action` loads the secrets into the job environment                |
| Infisical (open source)     | `infisical`           | `NAME` or `/folder/NAME`                        | `infisical login`                 | machine identity token in `INFISICAL_TOKEN`; CLI from npm `@infisical/cli`      |
| OpenBao or HashiCorp Vault  | `hashicorp-vault`     | `<path>#<field>` (KV v2; `kvVersion: 1` for v1) | `vault login`, `VAULT_TOKEN`      | `hashicorp/vault-action` with JWT/OIDC, `exportToken: true`                     |
| AWS Secrets Manager         | `aws-secrets-manager` | `<name or ARN>` or `<name>#<json field>`        | `aws sso login`, `profile` option | `aws-actions/configure-aws-credentials` assumes a role through OIDC             |
| Azure Key Vault             | `azure-key-vault`     | `<name>` or `<vault>/<name>` (`vault` option)   | `az login`                        | `azure/login` with OIDC federated credentials                                   |
| Google Cloud Secret Manager | `gcp-secret-manager`  | `<name>` or `<name>@<version>`, `#<json field>` | `gcloud auth login`               | `google-github-actions/auth` with Workload Identity Federation                  |
| macOS Keychain              | `macos-keychain`      | `<service>` or `<service>/<account>`            | built in, nothing to install      | not available: the same keys come from repository secrets as environment values |

Open source first (ADR 0017): OpenBao, Infisical and the macOS Keychain cost nothing; Bitwarden has a lasting free plan. Options per adapter: `infisical` → `env`, `projectId`, `domain` (self-hosted); `onepassword` → `account`; `bitwarden` → `serverUrl` (EU or self-hosted); `hashicorp-vault` → `address` (or `VAULT_ADDR`), `mount` (default `secret`), `kvVersion`, `namespace`, `tokenSecret` (default `VAULT_TOKEN`); `aws-secrets-manager` → `region`, `profile`; `azure-key-vault` → `vault`; `gcp-secret-manager` → `project`.

## Turn it on

1. Store each secret in the provider; give the pipeline its own identity with **read access to the test secrets only** (a 1Password service account, a Bitwarden machine account, a Vault role, a cloud role or principal). Never use a person's account in CI.
2. In `client.config.ts`, map each key to its reference and remove `enabled: false`.
3. In `.github/workflows/keystone.yml`, uncomment the provider's lines (permissions, environment and the authentication step). Cloud providers and Vault authenticate with OIDC (`id-token: write`), so no long-lived cloud keys are stored in GitHub.
4. Run once locally, then push. A missing CLI, login or permission fails the run with the key and the reason.

## Environments and CI secrets

- `npx keystone env check` reports drift in `client.config.ts`: environments that do not resolve, two environments pointing at the same system, credentials written into config.
- `npx keystone env sync --env qa --repo <owner>/<repo> --dry-run` lists the keys the `qa` environment maps in its secrets adapters and whether the vault has them; without `--dry-run` it copies them into the GitHub environment `qa` (create it first; `gh` signed in with permission to set secrets). Values go from the vault to GitHub directly, never to the screen or a file. Prefer OIDC in CI when the provider supports it; sync is for systems that need stored secrets.

## Rules

- **Least privilege:** one identity per pipeline, read-only, scoped to the test secrets of one environment.
- **Short-lived credentials:** OIDC and tokens issued per run over stored keys; rotate whatever must be stored.
- **No secrets in files:** no passwords in `client.config.ts`, test data, fixtures or recordings; `.env` files stay local and ignored.
- **Test accounts only:** secrets for test environments, never production customer credentials.
