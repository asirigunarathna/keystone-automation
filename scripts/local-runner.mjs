/**
 * Local GitHub Actions runner (#223): GitHub orchestrates, the compute happens on this machine in
 * a container, at no hosted-minute cost. Off by default; a workflow opts in per run.
 *
 *   npm run runner -- up [--repo <owner/name>] [--jobs <n>] [--labels keystone] [--image <ref>] [--host-network]
 *   npm run runner -- serve [--repo <owner/name>]... [--labels keystone]
 *   npm run runner -- status [--repo <owner/name>]...   online runners and queued runs; exit 1 if runs wait unserved
 *   npm run runner -- down [--repo <owner/name>]
 *
 * up: registers one ephemeral runner in a fresh container, which takes exactly one job and is
 * then removed; repeats for --jobs (default 1).
 * serve (#595): the CI/CD mode while hosted runners are unavailable — with the repository variable
 * KEYSTONE_RUNNER=local every workflow targets this machine; serve keeps one fresh ephemeral runner
 * per repository waiting, forever, beside a Docker-in-Docker engine on a private network, so jobs
 * that start systems under test get containers without the host's socket. Everything runs in
 * containers; nothing is installed on the host. Registration tokens come from gh (an owner or admin
 * session), live one hour and pass to the container through the environment, never argv or files.
 * down: stops this machine's runner containers and removes their registrations.
 *
 * Safety (GitHub's self-hosted runner guidance): private repositories only; ephemeral runners, so
 * no job sees another's files; the host's container socket is never mounted (serve gives jobs a
 * separate Docker-in-Docker engine); work comes here only through runner: local or KEYSTONE_RUNNER.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { tool } from './lib/bin.mjs';

/** The runner image: the official runner plus the GitHub CLI (ci/runner.Containerfile), built locally. */
const IMAGE_FILE = path.join(import.meta.dirname, '../ci/runner.Containerfile');
// Tagged by the Containerfile's content (#633): a change to the image definition builds a new image
// instead of reusing the old one under a fixed tag.
const IMAGE = `keystone/actions-runner:2.338.0-${createHash('sha256').update(readFileSync(IMAGE_FILE)).digest('hex').slice(0, 12)}`;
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
export function runnerContainerArgs({
  repo,
  name,
  labels,
  image = IMAGE,
  hostNetwork = false,
  engine,
  resources = LIMITS.runner,
}) {
  return [
    'run',
    '--rm',
    ...limits(resources),
    // --host-network: jobs reach systems the team runs on this machine (localhost), e.g. a deploy
    // verification of a local environment (#261). Off by default.
    ...(hostNetwork ? ['--network', 'host'] : []),
    // serve: the job's container engine is the Docker-in-Docker sidecar, never the host's socket.
    ...(engine ? ['--network', engine.network, '-e', `DOCKER_HOST=tcp://${engine.name}:2375`] : []),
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

const DIND_IMAGE = 'docker:28.5.1-dind';
/**
 * Resource caps (sustainability, #595): the Mac stays usable while jobs run. Everything shares the
 * container runtime's one lightweight VM; a job container and the engine each have a hard ceiling.
 * Override with --cpus and --memory for a heavy gate.
 */
export const LIMITS = { runner: { cpus: '2', memory: '3g' }, engine: { cpus: '2', memory: '2g' } };
const limits = ({ cpus, memory }) => ['--cpus', cpus, '--memory', memory, '--memory-swap', memory];
const ENGINE = { name: 'keystone-runner-engine', network: 'keystone-runner-net' };

/** The Docker-in-Docker engine jobs use in serve mode; pure, so its isolation is tested without Docker. */
export function engineContainerArgs({ name, network, resources = LIMITS.engine }) {
  return [
    'run',
    '-d',
    '--rm',
    ...limits(resources),
    '--privileged',
    '--name',
    name,
    '--network',
    network,
    '--label',
    'keystone.runner=1',
    // Reachable only on the private network: no published port, no TLS needed inside it.
    '-e',
    'DOCKER_TLS_CERTDIR=',
    DIND_IMAGE,
  ];
}

/** Builds the runner image once (in the container runtime) when this machine does not have it. */
function ensureImage(image) {
  if (image !== IMAGE) return;
  if (spawnSync(cli, ['image', 'inspect', image], { stdio: 'ignore' }).status === 0) return;
  const r = spawnSync(cli, ['build', '-t', image, '-f', IMAGE_FILE, path.dirname(IMAGE_FILE)], {
    stdio: 'inherit',
  });
  if (r.status !== 0) fail(`the runner image did not build (${cli} ${r.status})`);
  // Pin and prune (SUS-004): runner images of an older Containerfile are never used again.
  const tags = spawnSync(cli, ['images', 'keystone/actions-runner', '--format', '{{.Repository}}:{{.Tag}}'], {
    encoding: 'utf8',
  }).stdout;
  for (const old of tags.split('\n').filter((t) => t && t !== image))
    spawnSync(cli, ['rmi', old], { stdio: 'ignore' });
}

function startEngine() {
  const running = spawnSync(cli, ['ps', '-q', '--filter', `name=^${ENGINE.name}$`], { encoding: 'utf8' });
  if (running.stdout.trim()) return;
  spawnSync(cli, ['network', 'create', ENGINE.network], { stdio: 'ignore' });
  const r = spawnSync(cli, engineContainerArgs(ENGINE), { stdio: 'inherit' });
  if (r.status !== 0) fail(`the runner engine did not start (${cli} ${r.status})`);
}

function repoName() {
  return opt('repo') ?? gh('repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner');
}

function up() {
  const repo = canonical(opt('repo') ?? repoName());
  if (gh('api', `repos/${repo}`, '-q', '.private') !== 'true')
    fail(`${repo} is public: self-hosted runners serve private repositories only (GitHub guidance).`);
  const jobs = Number(opt('jobs', 1));
  ensureImage(opt('image', IMAGE));
  const labels = opt('labels', 'keystone');
  const hostNetwork = argv.includes('--host-network');
  for (let i = 1; i <= jobs; i++) {
    // Like serve: jobs that start containers get the Docker-in-Docker engine, checked before each job;
    // without it they found no Docker at all (an `up` runner failed the AI-DLC proof, 2026-10-18).
    if (!hostNetwork) startEngine();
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
        hostNetwork,
        ...(hostNetwork ? {} : { engine: ENGINE }),
      }),
      {
        stdio: 'inherit',
        env: { ...process.env, RUNNER_TOKEN: token },
      },
    );
    if (r.status !== 0) fail(`runner ${name} exited with ${r.status}`);
  }
}

/** One ephemeral runner for a repository, waiting for its job; resolves when the job is done. */
function runOnce(repo, labels) {
  const token = gh('api', '-X', 'POST', `repos/${repo}/actions/runners/registration-token`, '-q', '.token');
  const name = `${PREFIX}${os.hostname().split('.')[0]}-${Date.now()}`;
  console.log(`runner ${name}: waiting for a job of ${repo}`);
  return new Promise((resolve) => {
    const child = spawn(
      cli,
      runnerContainerArgs({ repo, name, labels, image: opt('image'), engine: ENGINE }),
      {
        stdio: 'inherit',
        env: { ...process.env, RUNNER_TOKEN: token },
      },
    );
    child.on('exit', resolve);
  });
}

/**
 * A repository's current name: GitHub's API follows a rename, runner registration does not, so a
 * runner registered under an old name is refused with 404 (acme-test-automation → keystone-acme).
 */
function canonical(repo) {
  const full = gh('api', `repos/${repo}`, '-q', '.full_name');
  if (full && full !== repo) console.log(`runner: ${repo} is now ${full}; using ${full}`);
  return full || repo;
}

async function serve() {
  const repos = (
    argv.includes('--repo') ? argv.filter((_, i) => argv[i - 1] === '--repo') : [repoName()]
  ).map(canonical);
  for (const repo of repos)
    if (gh('api', `repos/${repo}`, '-q', '.private') !== 'true')
      fail(`${repo} is public: self-hosted runners serve private repositories only (GitHub guidance).`);
  const labels = opt('labels', 'keystone');
  ensureImage(opt('image', IMAGE));
  startEngine();
  console.log(
    `serving ${repos.join(', ')} on labels self-hosted,${labels}; stop with npm run runner -- down`,
  );
  // Serve until stopped: a signal ends the loop after the current job instead of killing it mid-job.
  const stop = new AbortController();
  const serving = () => !stop.signal.aborted;
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      stop.abort();
      console.log(`runner: ${signal} — finishing the current job, then stopping`);
    });
  await Promise.all(
    repos.map(async (repo) => {
      while (serving()) {
        // The engine can stop between jobs (a container runtime restart, memory pressure): a job
        // without it fails every container step, so it is checked before each one (#633).
        startEngine();
        await runOnce(repo, labels);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }),
  );
}

function down() {
  const repo = repoName();
  const ids = spawnSync(cli, ['ps', '-q', '--filter', 'label=keystone.runner=1'], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter(Boolean);
  if (ids.length) spawnSync(cli, ['stop', ...ids], { stdio: 'inherit' });
  spawnSync(cli, ['network', 'rm', ENGINE.network], { stdio: 'ignore' });
  const runners = JSON.parse(gh('api', `repos/${repo}/actions/runners`, '-q', '.runners')) ?? [];
  for (const r of runners.filter((r) => r.name.startsWith(PREFIX)))
    gh('api', '-X', 'DELETE', `repos/${repo}/actions/runners/${r.id}`);
  console.log(
    `stopped ${ids.length} container(s); removed ${runners.filter((r) => r.name.startsWith(PREFIX)).length} registration(s)`,
  );
}

/**
 * Whether this machine is serving each repository: online runners, busy ones and queued jobs. Exits 1
 * when a repository has queued jobs and no online runner — jobs then wait forever, unnoticed (a serve
 * that had stopped left PR checks queued for 25 minutes, 2026-10-18).
 */
function status() {
  const repos = (
    argv.includes('--repo') ? argv.filter((_, i) => argv[i - 1] === '--repo') : [repoName()]
  ).map(canonical);
  let stuck = 0;
  // Ephemeral runners leave a normal gap between one job's runner and the next: while this machine's
  // serve loop runs for a repository, none online is "between jobs", not unserved (I-035).
  const serveArgs = spawnSync(tool('pgrep'), ['-fl', 'local-runner.mjs serve'], { encoding: 'utf8' }).stdout;
  for (const repo of repos) {
    const served = serveArgs.split('\n').some((l) => l.includes(repo) || l.includes(repo.split('/')[1]));
    const runners = (JSON.parse(gh('api', `repos/${repo}/actions/runners`, '-q', '.runners')) ?? []).filter(
      (r) => r.name.startsWith(PREFIX),
    );
    const online = runners.filter((r) => r.status === 'online');
    const queued =
      Number(gh('api', `repos/${repo}/actions/runs?status=queued&per_page=1`, '-q', '.total_count')) || 0;
    const unserved = queued > 0 && !online.length && !served;
    if (unserved) stuck++;
    console.log(
      `${repo}: ${online.length} online (${online.filter((r) => r.busy).length} busy), ${runners.length - online.length} offline, ${queued} queued run(s)${unserved ? ' — NOT SERVED: npm run runner -- serve' : !online.length && served ? ' — serve running, between jobs' : ''}`,
    );
  }
  process.exit(stuck ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (command === 'status') status();
  else if (command === 'up') up();
  else if (command === 'serve') await serve();
  else if (command === 'down') down();
  else
    fail(
      'Usage: npm run runner -- up [--repo <owner/name>] [--jobs <n>] [--labels keystone] [--host-network] | serve [--repo <owner/name>]... | status [--repo <owner/name>]... | down',
    );
}
