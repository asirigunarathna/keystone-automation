import { defineAdapter } from '@core';
import { mappedSecrets, optString, runCli } from '../shared';

const NAME = 'onepassword';

/**
 * 1Password through the `op` CLI: `op read op://<vault>/<item>/<field>`.
 * Locally the desktop app signs the CLI in; in CI a service account scoped to one vault
 * (OP_SERVICE_ACCOUNT_TOKEN), never a person's account.
 */
export const onePasswordSecrets = defineAdapter({
  name: NAME,
  kind: 'secrets',
  version: '1.0.0',
  status: 'experimental',
  description:
    '1Password secret references (op://vault/item/field) through the op CLI; service accounts in CI.',
  create: ({ options }) => {
    const account = optString(options, 'account');
    return mappedSecrets(
      NAME,
      options,
      (ref, key) =>
        runCli('op', ['read', '--no-newline', ...(account ? ['--account', account] : []), ref], {
          adapter: NAME,
          key,
          install: 'https://developer.1password.com/docs/cli/get-started/',
        }),
      // Vault and item names may contain spaces ("op://Keystone CI/acme admin/password").
      (ref) => ref === ref.trim() && /^op:\/\/[^/\n]+\/[^/\n]+\/[^\n]+$/.test(ref),
    );
  },
});
