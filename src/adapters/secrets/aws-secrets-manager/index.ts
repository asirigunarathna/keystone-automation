import { defineAdapter, FrameworkError } from '@core';
import { chomp, mappedSecrets, optString, pickField, runCli, splitRef } from '../shared';

const NAME = 'aws-secrets-manager';

/**
 * AWS Secrets Manager through the AWS CLI (preinstalled on GitHub-hosted runners).
 * Credentials come from the standard chain: an SSO profile locally, an OIDC-assumed role in CI
 * (aws-actions/configure-aws-credentials), never long-lived access keys. References are secret
 * names or ARNs, optionally "#field" for a JSON secret.
 */
export const awsSecretsManager = defineAdapter({
  name: NAME,
  kind: 'secrets',
  version: '1.0.0',
  status: 'experimental',
  description: 'AWS Secrets Manager (name or ARN, #field for JSON) through the AWS CLI; OIDC roles in CI.',
  create: ({ options }) => {
    const region = optString(options, 'region');
    const profile = optString(options, 'profile');
    return mappedSecrets(
      NAME,
      options,
      async (ref, key) => {
        const [id, field] = splitRef(ref);
        const out = chomp(
          await runCli(
            'aws',
            [
              'secretsmanager',
              'get-secret-value',
              '--secret-id',
              id,
              '--query',
              'SecretString',
              '--output',
              'text',
              ...(region ? ['--region', region] : []),
              ...(profile ? ['--profile', profile] : []),
            ],
            {
              adapter: NAME,
              key,
              install: 'https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html',
            },
          ),
        );
        // SecretString is absent for binary secrets; the CLI prints None.
        if (out === 'None')
          throw new FrameworkError(
            `Secrets adapter "${NAME}": ${key} is a binary secret; store it as a string`,
            'SECRETS_READ_FAILED',
          );
        return pickField(NAME, key, out, field);
      },
      (ref) => /^[\w/+=.@:-]+(#[\w.-]+)?$/.test(ref),
    );
  },
});
