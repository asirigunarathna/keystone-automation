import { defineAdapter } from '@core';
import { chomp, mappedSecrets, runCli } from '../shared';

const NAME = 'macos-keychain';

/**
 * The macOS login keychain through the built-in `security` tool, for local development only:
 * nothing to install or pay for. References are "service" or "service/account" of a generic
 * password. On other systems (CI runners) mapped keys fall through to the environment, so one
 * client config serves laptops and pipelines.
 */
export const macosKeychain = defineAdapter({
  name: NAME,
  kind: 'secrets',
  version: '1.0.0',
  status: 'experimental',
  description: 'macOS Keychain generic passwords (service or service/account) for local development.',
  create: ({ options }) =>
    mappedSecrets(
      NAME,
      options,
      async (ref, key) => {
        if (process.platform !== 'darwin') return undefined;
        const [service = ref, account] = ref.split('/');
        return chomp(
          await runCli(
            'security',
            ['find-generic-password', '-s', service, ...(account ? ['-a', account] : []), '-w'],
            {
              adapter: NAME,
              key,
              install: 'built into macOS',
            },
          ),
        );
      },
      (ref) => /^[^/\s][^/]*(\/[^/]+)?$/.test(ref),
    ),
});
