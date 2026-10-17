/**
 * Prove keystone-qe against the real AI-DLC in a container (#635): `npm run aidlc:proof`. Nothing
 * is installed on the host. The files the proof needs (templates/aidlc, scripts, ci) are copied into
 * the container rather than bind-mounted, so it also works on the local runners, whose Docker engine
 * cannot see the runner's workspace. AI-DLC is cloned at a pinned commit inside the container
 * (AIDLC_REF overrides it). Exits 1 on the first outcome that fails.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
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
} finally {
  docker(['rm', '-f', id]);
}
