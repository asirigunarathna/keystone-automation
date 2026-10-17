/**
 * Runs the test suite inside the Keystone runner image (ADR 0010) with any Docker-compatible
 * runtime (CONTAINER_CLI: docker by default — OrbStack, Docker, Colima — or podman).
 *
 *   npm run test:container [-- --fresh] [-- <playwright args>]
 *
 * Warm (default): reuse the image tagged by the lockfile hash and the node_modules volume.
 * Cold (--fresh): rebuild without cache, pull the base image, recreate the volume.
 * When the systems under test are up (npm run sut:up), the runner joins their network.
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const cli = process.env.CONTAINER_CLI || 'docker';
const args = process.argv.slice(2);
const fresh = args.includes('--fresh');
const pwArgs = args.filter((a) => a !== '--fresh');

const lockHash = createHash('sha256')
  .update(readFileSync(path.join(root, 'package-lock.json')))
  .digest('hex')
  .slice(0, 12);
const image = `keystone-runner:${lockHash}`;
const volume = `keystone-node-modules-${lockHash}`;
const run = (cmd, opts = {}) => execFileSync(cli, cmd, { stdio: 'inherit', cwd: root, ...opts });
const quiet = (cmd) => spawnSync(cli, cmd, { cwd: root, encoding: 'utf8' });

if (fresh) {
  quiet(['volume', 'rm', '-f', volume]);
  run(['build', '--no-cache', '--pull', '-f', 'Containerfile', '-t', image, '.']);
} else if (quiet(['image', 'inspect', image]).status !== 0) {
  run(['build', '-f', 'Containerfile', '-t', image, '.']);
}

// Pin and prune (SUS-004, #633): an image and node_modules volume per lockfile; the ones built for an
// older lockfile are never used again, so they go once the current one exists.
const stale = (list) => list.split('\n').filter((n) => n && !n.endsWith(lockHash));
for (const old of stale(
  quiet(['images', 'keystone-runner', '--format', '{{.Repository}}:{{.Tag}}']).stdout ?? '',
))
  quiet(['rmi', old]);
for (const old of stale(
  quiet(['volume', 'ls', '-q', '--filter', 'name=keystone-node-modules-']).stdout ?? '',
))
  quiet(['volume', 'rm', old]);

const sutNetwork = 'keystone-sut_default';
const network = quiet(['network', 'inspect', sutNetwork]).status === 0 ? ['--network', sutNetwork] : [];
// Perf and security lenses run natively, not in the runner (#410): they start their own containers.
console.log('runner container: perf and security projects run natively (npm run ks -- run --target local)');
const env = ['CLIENT', 'TEST_ENV', 'BROWSERS', 'WEB_BASE_URL', 'API_BASE_URL', 'LOG_LEVEL', 'RUN_TRIGGER']
  .filter((k) => process.env[k])
  .flatMap((k) => ['-e', `${k}=${process.env[k]}`]);

const result = spawnSync(
  cli,
  [
    'run',
    '--rm',
    '--init',
    '--ipc=host',
    ...network,
    ...env,
    // On Linux the run writes reports into the mounted repository as the host user (#602).
    ...(process.platform === 'linux' && process.getuid
      ? ['--user', `${process.getuid()}:${process.getgid()}`, '-e', 'HOME=/tmp']
      : []),
    '-e',
    'KEYSTONE_RUNNER_CONTAINER=1',
    '-v',
    `${root}:/work`,
    '-v',
    `${volume}:/work/node_modules`,
    '-w',
    '/work',
    image,
    'npx',
    'playwright',
    'test',
    '--workers=2',
    ...pwArgs,
  ],
  { stdio: 'inherit', cwd: root },
);
process.exit(result.status ?? 1);
