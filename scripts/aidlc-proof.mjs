/**
 * Prove keystone-qe against the real AI-DLC in a container (#635): `npm run aidlc:proof`. Nothing
 * is installed on the host. The files the proof needs (templates/aidlc, scripts, ci) are copied into
 * the container rather than bind-mounted, so it also works on the local runners, whose Docker engine
 * cannot see the runner's workspace. AI-DLC is cloned at a pinned commit inside the container
 * (AIDLC_REF overrides it). Exits 1 on the first outcome that fails.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';

const BUN_IMAGE = 'oven/bun:1.4.2';
const cli = process.env.KEYSTONE_CONTAINER_CLI ?? 'docker';
const docker = (args, opts = {}) => spawnSync(cli, args, { encoding: 'utf8', ...opts });

const script =
  'command -v git >/dev/null || (apt-get -qq update >/dev/null && apt-get -qq install -y git >/dev/null); ' +
  'sh /ks/ci/aidlc-proof.sh';
const created = docker([
  'create',
  '--cpus',
  '2',
  '--memory',
  '3g',
  ...(process.env.AIDLC_REF ? ['-e', `AIDLC_REF=${process.env.AIDLC_REF}`] : []),
  // KS_BUNDLES=1 also packs the proven plugin per harness for the GitHub Release (#638).
  ...(process.env.KS_BUNDLES === '1'
    ? [
        '-e',
        'KS_BUNDLES=1',
        '-e',
        `KS_VERSION=${JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version}`,
      ]
    : []),
  '--entrypoint',
  'sh',
  BUN_IMAGE,
  '-c',
  script,
]);
if (created.status !== 0) {
  process.stderr.write(created.stderr);
  process.exit(1);
}
const id = created.stdout.trim();
try {
  // Stage only what the proof reads, then copy that folder in as /ks.
  const stage = mkdtempSync(path.join(os.tmpdir(), 'ks-proof-'));
  for (const dir of ['templates/aidlc', 'scripts', 'ci'])
    cpSync(path.join(root, dir), path.join(stage, 'ks', dir), { recursive: true });
  const copy = docker(['cp', path.join(stage, 'ks'), `${id}:/ks`]);
  rmSync(stage, { recursive: true, force: true });
  if (copy.status !== 0) throw new Error(`aidlc:proof: copy into the container failed: ${copy.stderr}`);
  const run = docker(['start', '-a', id], { stdio: 'inherit' });
  process.exitCode = run.status ?? 1;
  // The bundles leave the container by docker cp, which works on the local runners' engine too.
  if (run.status === 0 && process.env.KS_BUNDLES === '1') {
    const out = path.join(root, 'reports/aidlc-bundles');
    rmSync(out, { recursive: true, force: true });
    mkdirSync(path.dirname(out), { recursive: true });
    const bundles = docker(['cp', `${id}:/out`, out]);
    if (bundles.status !== 0)
      throw new Error(`aidlc:proof: copying the bundles out failed: ${bundles.stderr}`);
    console.log(`aidlc:proof: bundles in ${path.relative(root, out)}`);
  }
} finally {
  docker(['rm', '-f', id]);
}
