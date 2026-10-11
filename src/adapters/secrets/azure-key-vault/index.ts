import { defineAdapter, FrameworkError } from '@core';
import { chomp, mappedSecrets, optString, pickField, runCli, splitRef } from '../shared';

const NAME = 'azure-key-vault';
const SECRET_NAME = /^[0-9a-zA-Z-]{1,127}$/;
const VAULT_NAME = /^[a-zA-Z][0-9a-zA-Z-]{1,22}[0-9a-zA-Z]$/;

/** "name", or "vault/name" to read from another vault than options.vault. */
function parse(ref: string, vault: string | undefined): { vault?: string; name: string } {
  const [path] = splitRef(ref);
  const [first = '', second] = path.split('/');
  return second === undefined ? { vault, name: path } : { vault: first, name: second };
}

/**
 * Azure Key Vault through the Azure CLI (preinstalled on GitHub-hosted runners).
 * `az login` locally; in CI azure/login with OIDC federated credentials and a principal holding
 * the "Key Vault Secrets User" role on the vault, never a client secret.
 */
export const azureKeyVault = defineAdapter({
  name: NAME,
  kind: 'secrets',
  version: '1.0.0',
  status: 'experimental',
  description:
    'Azure Key Vault secrets (name or vault/name, #field for JSON) through the Azure CLI; OIDC in CI.',
  create: ({ options }) => {
    const vault = optString(options, 'vault');
    return mappedSecrets(
      NAME,
      options,
      async (ref, key) => {
        const target = parse(ref, vault);
        if (!target.vault)
          throw new FrameworkError(
            `Secrets adapter "${NAME}": set options.vault or use "vault/name" for ${key}`,
            'SECRETS_INVALID_OPTIONS',
          );
        const out = await runCli(
          'az',
          [
            'keyvault',
            'secret',
            'show',
            '--vault-name',
            target.vault,
            '--name',
            target.name,
            '--query',
            'value',
            '--output',
            'tsv',
          ],
          { adapter: NAME, key, install: 'https://learn.microsoft.com/cli/azure/install-azure-cli' },
        );
        return pickField(NAME, key, chomp(out), splitRef(ref)[1]);
      },
      (ref) => {
        const { vault: v, name } = parse(ref, vault);
        return (
          splitRef(ref)[0].split('/').length <= 2 &&
          SECRET_NAME.test(name) &&
          (v === undefined || VAULT_NAME.test(v))
        );
      },
    );
  },
});
