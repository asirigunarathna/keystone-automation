import { defineAdapter } from '@core';
import { mappedSecrets, optString, pickField, runCli, splitRef } from '../shared';

const NAME = 'gcp-secret-manager';

/** "name", "name@version" (default latest); "#field" reads one field of a JSON secret. */
const parse = (ref: string) => {
  const [path, field] = splitRef(ref);
  const [name = '', version = 'latest'] = path.split('@');
  return { name, version, field };
};

/**
 * Google Cloud Secret Manager through gcloud (preinstalled on GitHub-hosted runners).
 * `gcloud auth login` locally; in CI google-github-actions/auth with Workload Identity Federation
 * and the "Secret Manager Secret Accessor" role, never a service account key file.
 * gcloud prints the payload exactly, so nothing is trimmed.
 */
export const gcpSecretManager = defineAdapter({
  name: NAME,
  kind: 'secrets',
  version: '1.0.0',
  status: 'experimental',
  description:
    'Google Cloud Secret Manager (name@version, #field for JSON) through gcloud; workload identity in CI.',
  create: ({ options }) => {
    const project = optString(options, 'project');
    return mappedSecrets(
      NAME,
      options,
      async (ref, key) => {
        const { name, version, field } = parse(ref);
        const out = await runCli(
          'gcloud',
          [
            'secrets',
            'versions',
            'access',
            version,
            `--secret=${name}`,
            ...(project ? [`--project=${project}`] : []),
          ],
          { adapter: NAME, key, install: 'https://cloud.google.com/sdk/docs/install' },
        );
        return pickField(NAME, key, out, field);
      },
      (ref) => {
        const { name, version } = parse(ref);
        return /^[\w-]{1,255}$/.test(name) && /^(latest|\d+)$/.test(version);
      },
    );
  },
});
