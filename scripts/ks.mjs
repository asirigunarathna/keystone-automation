/**
 * One command for any run (#220, ADR 0010): which client, which environment, which cases, where.
 *
 *   npm run ks -- client new [--from <profile.json>]    guided setup: asks, validates, writes the profile (#487)
 *   npm run ks -- init --profile <profile.json>        generate a client framework (#295)
 *   npm run ks -- rules explain --client <c>            setup decisions with their reasons (#361)
 *   npm run ks -- rules audit --client <c> --release <v> [--strict]   evidence per must rule (#392)
 *   npm run ks -- run [--client <name>] [--env <env>] [--trigger <t> | --suite <tag>]
 *                     [--target local|container|cloud] [--fresh] [-- <playwright args>]
 *
 *   npm run ks -- run --trigger pr                         affected @smoke/@sanity cases, natively
 *   npm run ks -- run --suite regression --target container
 *   npm run ks -- run --client acme --env qa --trigger stage --target cloud
 *
 * --trigger applies the run policy (core DEFAULT_RUN_POLICY + client runPolicy); --suite selects
 * one tag (smoke, sanity, regression, e2e, feature:<name>, domain:<name>). The target defaults to
 * local; heavy and repeated runs belong on container, shared gates on cloud (execution rule).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { nodeBin, packageArgs, tool } from './lib/bin.mjs';

const root = path.resolve(import.meta.dirname, '..');
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

const [command, ...argv] = process.argv.slice(2);

// ks init --profile <file>: the profile-driven framework generator (#295).
// Guided client setup (#487): ks client new [--from <profile.json>] [--answers <file>] [--out <file>] [--generate].
if (command === 'client' && argv[0] === 'new') {
  const r = spawnSync(nodeBin, [path.join(root, 'scripts/client-new.mjs'), ...argv.slice(1)], {
    stdio: 'inherit',
    cwd: process.cwd(),
  });
  process.exit(r.status ?? 1);
}
if (command === 'init') {
  const r = spawnSync(nodeBin, [path.join(root, 'scripts/generate-client.mjs'), ...argv], {
    stdio: 'inherit',
    cwd: root,
  });
  process.exit(r.status ?? 1);
}
// Versioned client deliveries (#364): ks delivery init | release | build | list.
if (command === 'delivery') {
  const r = spawnSync(nodeBin, [path.join(root, 'scripts/delivery.mjs'), ...argv], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
// Tester platform (#362): ks pack add | ks case new | ks matrix.
if (['pack', 'case', 'matrix'].includes(command)) {
  const r = spawnSync(nodeBin, [path.join(root, 'scripts/platform.mjs'), command, ...argv], {
    stdio: 'inherit',
  });
  process.exit(r.status ?? 1);
}
// ks rules audit --client <c> --release <v>: evidence per applicable must rule (#392).
if (command === 'rules' && argv[0] === 'audit') {
  const r = spawnSync(nodeBin, [path.join(root, 'scripts/rules-audit.mjs'), ...argv.slice(1)], {
    stdio: 'inherit',
  });
  process.exit(r.status ?? 1);
}
// ks rules explain --client <c>: every setup decision with its reason (#361).
if (command === 'rules') {
  const client = argv[argv.indexOf('--client') + 1];
  const file = path.join(root, 'clients', client ?? '', 'keystone.decisions.json');
  if (argv[0] !== 'explain' || !client || !existsSync(file)) {
    console.error('Usage: npm run ks -- rules explain --client <c>   (after npm run ks -- init)');
    process.exit(1);
  }
  const { decisions } = JSON.parse(readFileSync(file, 'utf8'));
  for (const kind of [...new Set(decisions.map((d) => d.kind))]) {
    console.log(`\n${kind}`);
    for (const d of decisions.filter((x) => x.kind === kind))
      console.log(`  ${d.key}${d.value ? ` = ${d.value}` : ''} — ${d.why}`);
  }
  process.exit(0);
}
if (command !== 'run')
  fail(
    'Usage: npm run ks -- run [--client] [--env] [--trigger|--suite] [--target] [--fresh] [-- <playwright args>]',
  );

const split = argv.indexOf('--');
const own = split === -1 ? argv : argv.slice(0, split);
const passthrough = split === -1 ? [] : argv.slice(split + 1);
const opt = (name) => {
  const i = own.indexOf(`--${name}`);
  return i === -1 ? undefined : own[i + 1];
};

const target = opt('target') ?? 'local';
const trigger = opt('trigger');
const suite = opt('suite');
if (!['local', 'container', 'cloud'].includes(target))
  fail(`Unknown target "${target}": local, container or cloud`);
if (trigger && suite) fail('Use --trigger or --suite, not both');

const env = { ...process.env };
if (opt('client')) env.CLIENT = opt('client');
if (opt('env')) env.TEST_ENV = opt('env');
if (trigger) env.RUN_TRIGGER = trigger;

const args = [...passthrough];
if (suite) args.unshift('--grep', `@${suite.replace(/^@/, '')}(?=\\s|$)`);
if (trigger && ['pre-push', 'pr'].includes(trigger) && !args.some((a) => a.startsWith('--only-changed'))) {
  args.unshift('--only-changed=origin/dev');
}

function runCloud() {
  const repo = execFileSync(
    tool('gh'),
    ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'],
    {
      encoding: 'utf8',
    },
  ).trim();
  const ref = execFileSync(tool('git'), ['rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  const inputs = { client: env.CLIENT ?? '', env: env.TEST_ENV ?? 'dev', trigger: trigger ?? 'stage' };
  if (suite)
    console.warn('cloud runs select by trigger; --suite is ignored (use a client runPolicy trigger)');
  const fields = Object.entries(inputs).flatMap(([k, v]) => ['-f', `inputs[${k}]=${v}`]);
  const started = new Date().toISOString();
  execFileSync(tool('gh'), [
    'api',
    '-X',
    'POST',
    `repos/${repo}/actions/workflows/ci.yml/dispatches`,
    '-f',
    `ref=${ref}`,
    ...fields,
  ]);
  console.log(`cloud run requested on ${ref}: ${JSON.stringify(inputs)}`);
  // Poll over REST at 30 s: the GraphQL budget is shared with the owner's tools (AGENTS.md).
  const query = `repos/${repo}/actions/workflows/ci.yml/runs?event=workflow_dispatch&branch=${ref}&per_page=5`;
  // CI runs finish within the workflow's own timeouts; stop waiting after three hours.
  const deadline = Date.now() + 3 * 60 * 60 * 1000;
  while (Date.now() < deadline) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30_000);
    const runs = JSON.parse(execFileSync(tool('gh'), ['api', query], { encoding: 'utf8' })).workflow_runs;
    const mine = runs.find((r) => r.created_at >= started.slice(0, 19));
    if (!mine) continue;
    if (mine.status === 'completed') {
      console.log(`${mine.conclusion}: ${mine.html_url}`);
      process.exit(mine.conclusion === 'success' ? 0 : 1);
    }
  }
  console.error(`cloud run still not finished after three hours: see ${query.split('?')[0]}`);
  process.exit(1);
}

if (target === 'cloud') runCloud();

const container = target === 'container';
const cmd = container
  ? [
      nodeBin,
      [path.join(root, 'scripts/container.mjs'), ...(own.includes('--fresh') ? ['--fresh'] : []), ...args],
    ]
  : [nodeBin, packageArgs('@playwright/test', 'playwright', ['test', ...args])];
const result = spawnSync(cmd[0], cmd[1], { stdio: 'inherit', cwd: root, env });
process.exit(result.status ?? 1);
