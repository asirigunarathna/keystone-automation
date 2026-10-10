import { defineAdapter, FrameworkError } from '@core';
import { mappedSecrets, optString, pickField, runCli, splitRef } from '../shared';

const NAME = 'bitwarden';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Bitwarden Secrets Manager through the `bws` CLI: `bws secret get <secret id>`.
 * Authenticates with a machine account access token (BWS_ACCESS_TOKEN) scoped to one project;
 * references are secret ids, optionally "#field" for a JSON value.
 */
export const bitwardenSecrets = defineAdapter({
  name: NAME,
  kind: 'secrets',
  version: '1.0.0',
  status: 'experimental',
  description: 'Bitwarden Secrets Manager secret ids through the bws CLI; machine account tokens in CI.',
  create: ({ options }) => {
    const server = optString(options, 'serverUrl');
    return mappedSecrets(
      NAME,
      options,
      async (ref, key) => {
        const [id, field] = splitRef(ref);
        const out = await runCli(
          'bws',
          ['secret', 'get', id, '--output', 'json', ...(server ? ['--server-url', server] : [])],
          { adapter: NAME, key, install: 'https://bitwarden.com/help/secrets-manager-cli/' },
        );
        let value: unknown;
        try {
          value = (JSON.parse(out) as { value?: unknown }).value;
        } catch {
          value = undefined;
        }
        if (typeof value !== 'string')
          throw new FrameworkError(
            `Secrets adapter "${NAME}": ${key} returned no value`,
            'SECRETS_READ_FAILED',
          );
        return pickField(NAME, key, value, field);
      },
      (ref) => UUID.test(splitRef(ref)[0]),
    );
  },
});
