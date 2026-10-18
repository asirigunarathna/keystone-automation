/**
 * Keystone workbench (#640): a browser desktop over KasmVNC with VS Code, Claude Code and AI-DLC,
 * working on a local repository mounted in. Nothing is installed on the host; the desktop runs in a
 * container and is reachable only from this machine.
 *
 *   npm run workbench -- up [--repo <path>] [--agents <keystone-agents path>]
 *                                             build if needed, start, print where to open it
 *   npm run workbench -- status
 *   npm run workbench -- down                 stop and remove (anything signed in inside goes with it)
 *
 * The password is generated once into the macOS Keychain (service keystone-workbench) and passed to
 * the container through the environment, never argv or a file. Models: a local Ollama on the host
 * is reachable from the desktop at http://host.docker.internal:11434.
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { tool } from './lib/bin.mjs';
import { projectRoot as root } from './lib/project.mjs';

export const NAME = 'keystone-workbench';
export const PORT = 6901;
export const KEYCHAIN = 'keystone-workbench';
const FILE = path.join(root, 'ci/workbench.Containerfile');
export const imageTag = (containerfile) =>
  `keystone/workbench:${createHash('sha256').update(containerfile).digest('hex').slice(0, 12)}`;

/** The run arguments; pure, so isolation is tested without Docker. */
export function workbenchArgs({ image, repo, agents, resources = { cpus: '2', memory: '3g' } }) {
  const into = `/home/kasm-user/${path.basename(repo)}`;
  return [
    'run',
    '-d',
    '--name',
    NAME,
    '--label',
    'keystone.workbench=1',
    '--cpus',
    resources.cpus,
    '--memory',
    resources.memory,
    '--shm-size',
    '1g',
    // Reachable from this machine only.
    '-p',
    `127.0.0.1:${PORT}:${PORT}`,
    // The value comes from the environment of this command, never argv.
    '-e',
    'VNC_PW',
    '--add-host',
    'host.docker.internal:host-gateway',
    '-v',
    `${repo}:${into}`,
    // Agent configuration from keystone-agents, read-only: opencode talks to the host's Ollama only.
    // Outside the home folder: Kasm copies its default profile into the home at start, and a mount
    // inside it would leave folders it cannot write (#640).
    ...(agents
      ? [
          '-v',
          `${agents}/agents/opencode/opencode.json:/opt/keystone-agents/opencode.json:ro`,
          '-e',
          'OPENCODE_CONFIG=/opt/keystone-agents/opencode.json',
        ]
      : []),
    '-w',
    into,
    image,
  ];
}

// Commands by absolute path, never through PATH (scripts/lib/bin.mjs).
const cli = tool(process.env.KEYSTONE_CONTAINER_CLI ?? 'docker');
const run = (args, opts = {}) => spawnSync(cli, args, { encoding: 'utf8', ...opts });
const fail = (msg) => {
  console.error(`workbench: ${msg}`);
  process.exit(1);
};
const opt = (argv, n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);

/** The workbench password from the macOS Keychain, generated there on first use. */
export function password() {
  const find = spawnSync(
    tool('security'),
    ['find-generic-password', '-s', KEYCHAIN, '-a', os.userInfo().username, '-w'],
    {
      encoding: 'utf8',
    },
  );
  if (find.status === 0) return find.stdout.trim();
  const pw = randomBytes(18).toString('base64url');
  // Through security's interactive mode on stdin: an argument would show the password to every local
  // process (ps); stdin does not. The base64url alphabet needs no quoting.
  const add = spawnSync(tool('security'), ['-i'], {
    input: `add-generic-password -s ${KEYCHAIN} -a ${os.userInfo().username} -w ${pw}\n`,
  });
  if (add.status !== 0) fail('could not store the password in the Keychain');
  return pw;
}

function up(argv) {
  if (run(['ps', '-q', '--filter', `name=^${NAME}$`]).stdout.trim()) return status();
  const repo = path.resolve(opt(argv, 'repo') ?? path.join(root, '../keystone-acme'));
  const image = imageTag(readFileSync(FILE));
  if (run(['image', 'inspect', image]).status !== 0) {
    console.log(`workbench: building ${image} (once per image definition)`);
    const b = run(['build', '-t', image, '-f', FILE, path.dirname(FILE)], { stdio: 'inherit' });
    if (b.status !== 0) fail('the image did not build');
    for (const old of run(['images', 'keystone/workbench', '--format', '{{.Repository}}:{{.Tag}}'])
      .stdout.split('\n')
      .filter((t) => t && t !== image))
      run(['rmi', old]);
  }
  run(['rm', '-f', NAME]);
  const agents = path.resolve(opt(argv, 'agents') ?? path.join(root, '../keystone-agents'));
  const started = run(workbenchArgs({ image, repo, agents: existsSync(agents) ? agents : undefined }), {
    env: { ...process.env, VNC_PW: password() },
  });
  if (started.status !== 0) fail(started.stderr.trim());
  // Join the control room's network so its front door serves the desktop at /workbench/ (#640).
  run(['network', 'connect', 'keystone-control-room_default', NAME]);
  console.log(`workbench: in the control room at http://localhost:6900 (or https://localhost:${PORT}); user kasm_user
password: security find-generic-password -s ${KEYCHAIN} -w   (in your Terminal; it stays in the Keychain)
repository: ${repo} → /home/kasm-user/${path.basename(repo)}
stop: npm run workbench -- down`);
}

function status() {
  const s = run(['ps', '--filter', `name=^${NAME}$`, '--format', '{{.Status}}']).stdout.trim();
  console.log(s ? `workbench: running (${s}) at https://localhost:${PORT}` : 'workbench: not running');
}

function down() {
  run(['rm', '-f', NAME]);
  console.log('workbench: stopped and removed; nothing signed in inside it remains');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [command, ...argv] = process.argv.slice(2);
  if (command === 'up') up(argv);
  else if (command === 'status') status();
  else if (command === 'down') down();
  else fail('usage: npm run workbench -- up [--repo <path>] | status | down');
}
