/**
 * Local GitHub Actions runner (#223): GitHub orchestrates, the compute happens on this machine in
 * a container, at no hosted-minute cost. Off by default; a workflow opts in per run.
 *
 *   npm run runner -- up [--repo <owner/name>] [--jobs <n>] [--labels keystone] [--image <ref>] [--host-network]
 *   npm run runner -- down [--repo <owner/name>]
 *
 * up: registers one ephemeral runner in a fresh container, which takes exactly one job and is
 * then removed; repeats for --jobs (default 1). Registration tokens come from gh (an owner or admin
 * session), live one hour and pass to the container through the environment, never argv or files.
 * down: stops this machine's runner containers and removes their registrations.
 *
 * Safety (GitHub's self-hosted runner guidance): private repositories only; ephemeral runners, so
 * no job sees another's files; no container socket mounted (perf and security lenses run natively,
 * #410); workflows send work here only on an explicit input (runner: local), never for pull requests.
 */
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { tool } from './lib/bin.mjs';

const IMAGE = 'ghcr.io/actions/actions-runner:2.338.0';
const PREFIX = 'keystone-runner-';
const cli = process.env.CONTAINER_CLI || 'docker';
const [command, ...argv] = process.argv.slice(2);
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);

const fail = (m) => {
  console.error(m);
  process.exit(1);
};
const gh = (...args) => {
  const r = spawnSync(tool('gh'), args, { encoding: 'utf8' });
  if (r.status !== 0)
    fail(`gh ${args.slice(0, 3).join(' ')} failed: ${(r.stderr || r.error?.message || '').split('\n')[0]}`);
  return r.stdout.trim();
};

/** Runner settings a container needs; pure, so the safety properties are tested without Docker. */
export function runnerContainerArgs({ repo, name, labels, image = IMAGE, hostNetwork = false }) {
  return [
    'run',
    '--rm',
    // --host-network: jobs reach systems the team runs on this machine (localhost), e.g. a deploy
    // verification of a local environment (#261). Off by default.
    ...(hostNetwork ? ['--network', 'host'] : []),
    '--name',
    name,
    '--label',
    'keystone.runner=1',
    // Token from this process's environment, so it never appears in argv or a file.
    '-e',
    'RUNNER_TOKEN',
    image,
    'bash',
    '-c',
    [
      './config.sh',
      `--url https://github.com/${repo}`,
      '--token "$RUNNER_TOKEN"',
      `--name ${name}`,
      `--labels ${labels}`,
      '--ephemeral --unattended --disableupdate --replace',
      '&& unset RUNNER_TOKEN && ./run.sh',
    ].join(' '),
  ];
}

function repoName() {
  return opt('repo') ?? gh('repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner');
}

function up() {
  const repo = repoName();
  if (gh('api', `repos/${repo}`, '-q', '.private') !== 'true')
    fail(`${repo} is public: self-hosted runners serve private repositories only (GitHub guidance).`);
  const jobs = Number(opt('jobs', 1));
  const labels = opt('labels', 'keystone');
  for (let i = 1; i <= jobs; i++) {
    const token = gh('api', '-X', 'POST', `repos/${repo}/actions/runners/registration-token`, '-q', '.token');
    const name = `${PREFIX}${os.hostname().split('.')[0]}-${Date.now()}`;
    console.log(`runner ${name}: waiting for one job (${i}/${jobs}) on labels self-hosted,${labels}`);
    const r = spawnSync(
      cli,
      runnerContainerArgs({
        repo,
        name,
        labels,
        image: opt('image'),
        hostNetwork: argv.includes('--host-network'),
      }),
      {
        stdio: 'inherit',
        env: { ...process.env, RUNNER_TOKEN: token },
      },
    );
    if (r.status !== 0) fail(`runner ${name} exited with ${r.status}`);
  }
}

function down() {
  const repo = repoName();
  const ids = spawnSync(cli, ['ps', '-q', '--filter', 'label=keystone.runner=1'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter(Boolean);
  if (ids.length) spawnSync(cli, ['stop', ...ids], { stdio: 'inherit' });
  const runners = JSON.parse(gh('api', `repos/${repo}/actions/runners`, '-q', '.runners')) ?? [];
  for (const r of runners.filter((r) => r.name.startsWith(PREFIX)))
    gh('api', '-X', 'DELETE', `repos/${repo}/actions/runners/${r.id}`);
  console.log(
    `stopped ${ids.length} container(s); removed ${runners.filter((r) => r.name.startsWith(PREFIX)).length} registration(s)`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (command === 'up') up();
  else if (command === 'down') down();
  else
    fail(
      'Usage: npm run runner -- up [--repo <owner/name>] [--jobs <n>] [--labels keystone] [--host-network] | down',
    );
}
