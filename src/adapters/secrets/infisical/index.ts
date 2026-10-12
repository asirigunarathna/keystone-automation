import { defineAdapter } from '@core';
import { chomp, mappedSecrets, optString, runCli } from '../shared';

const NAME = 'infisical';

/**
 * Infisical (open source secrets manager, self-hosted or cloud) through its CLI:
 * `infisical secrets get <NAME> --plain`. References are "NAME" or "/folder/NAME". Locally
 * `infisical login`; in CI a machine identity token in INFISICAL_TOKEN. Options: env (the
 * Infisical environment slug, default dev), projectId, domain (self-hosted API URL).
 */
export const infisicalSecrets = defineAdapter({
  name: NAME,
  kind: 'secrets',
  version: '1.0.0',
  status: 'experimental',
  description: 'Infisical (open source) secrets through its CLI; machine identities in CI.',
  create: ({ options }) => {
    const env = optString(options, 'env') ?? 'dev';
    const projectId = optString(options, 'projectId');
    const domain = optString(options, 'domain');
    return mappedSecrets(
      NAME,
      options,
      async (ref, key) => {
        const slash = ref.lastIndexOf('/');
        const [folder, name] =
          slash > 0 ? [ref.slice(0, slash), ref.slice(slash + 1)] : ['/', ref.replace(/^\//, '')];
        return chomp(
          await runCli(
            'infisical',
            [
              'secrets',
              'get',
              name,
              '--plain',
              `--env=${env}`,
              `--path=${folder}`,
              ...(projectId ? [`--projectId=${projectId}`] : []),
              ...(domain ? [`--domain=${domain}`] : []),
            ],
            { adapter: NAME, key, install: 'https://infisical.com/docs/cli/overview' },
          ),
        );
      },
      // path segments then the secret name: [/folder…/]NAME, validated without backtracking
      (ref) => {
        const parts = ref.split('/');
        const name = parts.pop() ?? '';
        const folders = parts[0] === '' ? parts.slice(1) : parts;
        return (
          /^[A-Za-z_][\w-]*$/.test(name) &&
          (parts.length === 0 || parts[0] === '') &&
          folders.every((f) => /^[\w-]+$/.test(f))
        );
      },
    );
  },
});
