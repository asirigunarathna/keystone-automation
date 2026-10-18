import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Keystone workbench (#640): the desktop is reachable from this machine only, the password never
// reaches argv, the host's container socket is never mounted, and the image tag follows its definition.
const lib = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/workbench.mjs')).href)) as {
    workbenchArgs: (o: { image: string; repo: string; agents?: string }) => string[];
    imageTag: (containerfile: string) => string;
    PORT: number;
  };

test('the workbench is local-only, takes its password from the environment and mounts only the repository', async () => {
  const { workbenchArgs, PORT } = await lib();
  const args = workbenchArgs({ image: 'keystone/workbench:abc', repo: '/Users/me/Repo/keystone-acme' });
  expect(args).toContain(`127.0.0.1:${PORT}:${PORT}`);
  expect(args.join(' ')).not.toMatch(/-p \d+:\d+/); // never published on every interface
  expect(args[args.indexOf('-e') + 1]).toBe('VNC_PW'); // name only: the value comes from the environment
  expect(args.join(' ')).not.toContain('docker.sock');
  expect(args.filter((a, i) => args[i - 1] === '-v')).toEqual([
    '/Users/me/Repo/keystone-acme:/home/kasm-user/keystone-acme',
  ]);
  expect(args.at(-1)).toBe('keystone/workbench:abc');
  // With keystone-agents, opencode's configuration is mounted read-only outside the home folder.
  const withAgents = workbenchArgs({ image: 'i', repo: '/r/acme', agents: '/r/keystone-agents' });
  expect(withAgents.filter((a, i) => withAgents[i - 1] === '-v')).toEqual([
    '/r/acme:/home/kasm-user/acme',
    '/r/keystone-agents/agents/opencode/opencode.json:/opt/keystone-agents/opencode.json:ro',
  ]);
});

test('a changed image definition gets a new tag', async () => {
  const { imageTag } = await lib();
  expect(imageTag('FROM a')).not.toBe(imageTag('FROM b'));
  expect(imageTag('FROM a')).toMatch(/^keystone\/workbench:[0-9a-f]{12}$/);
});
