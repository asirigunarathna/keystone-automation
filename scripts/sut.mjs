/**
 * Starts, checks and stops the systems under test with any Docker-compatible runtime (ADR 0010).
 * CONTAINER_CLI picks the CLI: docker (default; OrbStack, Docker, Colima) or podman. The compose
 * file is SUT_COMPOSE, else compose/sut.yaml (a client's systems), else compose/proving-ground.yaml
 * (Keystone's). Readiness probes come from the file's `x-keystone-probes`.
 *
 *   npm run sut:up [-- --fresh]   start and wait until every system answers (--fresh: pull, recreate)
 *   npm run sut:status            which systems answer
 *   npm run sut:down              stop and remove containers and volumes
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';

const cli = process.env.CONTAINER_CLI || 'docker';
const file = [process.env.SUT_COMPOSE, 'compose/sut.yaml', 'compose/proving-ground.yaml']
  .filter(Boolean)
  .map((f) => path.resolve(root, f))
  .find((f) => existsSync(f));
if (!file) {
  console.error('No compose file: set SUT_COMPOSE or create compose/sut.yaml (see compose/sut.example.yaml)');
  process.exit(1);
}
const [command = 'status', ...flags] = process.argv.slice(2);

/** Readiness probes from the compose file's `x-keystone-probes` (name → URL answering 200 when ready). */
const PROBES =
  JSON.parse(execFileSync(cli, ['compose', '-f', file, 'config', '--format', 'json'], { encoding: 'utf8' }))[
    'x-keystone-probes'
  ] ?? {};

const compose = (...args) => execFileSync(cli, ['compose', '-f', file, ...args], { stdio: 'inherit' });

async function answers(url) {
  // A referenced timer: AbortSignal.timeout's timer is unreferenced, so a stalled connection to a
  // booting container could empty the event loop and end the process (exit 13) mid-wait.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    return (await fetch(url, { signal: controller.signal })).ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function waitReady(timeoutMs = 180_000) {
  const started = Date.now();
  const pending = new Set(Object.keys(PROBES));
  while (pending.size && Date.now() - started < timeoutMs) {
    for (const name of [...pending]) {
      if (await answers(PROBES[name])) {
        pending.delete(name);
        console.log(`${name} ready in ${Math.round((Date.now() - started) / 1000)}s`);
      }
    }
    if (pending.size) await new Promise((r) => setTimeout(r, 2000));
  }
  if (pending.size) throw new Error(`Not ready after ${timeoutMs / 1000}s: ${[...pending].join(', ')}`);
}

if (command === 'up') {
  const fresh = flags.includes('--fresh');
  compose('up', '-d', ...(fresh ? ['--pull', 'always', '--force-recreate', '--renew-anon-volumes'] : []));
  await waitReady();
} else if (command === 'down') {
  compose('down', '--volumes', '--remove-orphans');
} else if (command === 'status') {
  for (const [name, url] of Object.entries(PROBES))
    console.log(`${name}: ${(await answers(url)) ? 'up' : 'down'}`);
} else {
  console.error('Usage: node scripts/sut.mjs up [--fresh] | status | down');
  process.exit(1);
}
