/**
 * Lanes (#640): heavy local work on the owner's Mac runs one lane at a time, so browser, Android and
 * iOS testing never run together and an agent's model never competes with an emulator. A lane is a
 * lock file under ~/.keystone/lanes held by a live process; a dead holder's lock is reclaimed.
 *
 *   node scripts/lanes.mjs run <lane> -- <command...>   hold the lane for one command (preferred)
 *   node scripts/lanes.mjs acquire <lane> [--pid <n>]   hold it for a process (released when it exits)
 *   node scripts/lanes.mjs release <lane>
 *   node scripts/lanes.mjs status
 *
 * Every acquire, wait and release appears in the control room. Lanes: browser, android, ios, model.
 */
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { tool } from './lib/bin.mjs';

export const DIR = path.join(os.homedir(), '.keystone/lanes');
const LOGS = path.join(os.homedir(), '.keystone/logs');

/** Which lanes cannot run beside which, and the free memory each needs to start (GB). */
export const LANES = {
  browser: { excludes: ['android', 'ios'], needsGB: 2 },
  android: { excludes: ['browser', 'ios', 'model'], needsGB: 4 },
  ios: { excludes: ['browser', 'android', 'model'], needsGB: 4 },
  model: { excludes: ['android', 'ios'], needsGB: 5 },
};

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Lanes held by a live process; stale locks are removed. */
export function held(dir = DIR) {
  mkdirSync(dir, { recursive: true });
  const out = {};
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const lock = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    if (alive(lock.pid)) out[f.slice(0, -5)] = lock;
    else rmSync(path.join(dir, f), { force: true });
  }
  return out;
}

/** Why a lane cannot start now, or null. Pure apart from the inputs, so it is tested directly. */
export function blocker(lane, holding, freeGB) {
  if (!LANES[lane]) return `unknown lane "${lane}" (lanes: ${Object.keys(LANES).join(', ')})`;
  if (holding[lane]) return `${lane} is held by ${holding[lane].what} (pid ${holding[lane].pid})`;
  const clash = Object.keys(holding).find(
    (h) => LANES[lane].excludes.includes(h) || LANES[h]?.excludes.includes(lane),
  );
  if (clash) return `${lane} cannot run beside ${clash} (${holding[clash].what})`;
  if (freeGB < LANES[lane].needsGB)
    return `${lane} needs ${LANES[lane].needsGB} GB free; ${freeGB.toFixed(1)} GB is free`;
  return null;
}

/** Memory macOS can hand out now: free, inactive and purgeable pages (vm_stat). */
export function freeGB() {
  if (process.platform !== 'darwin') return os.freemem() / 1e9;
  const vm = spawnSync(tool('vm_stat'), { encoding: 'utf8' }).stdout;
  const page = Number(vm.match(/page size of (\d+)/)?.[1] ?? 16384);
  const pages = (k) => Number(vm.match(new RegExp(`${k}:\\s+(\\d+)`))?.[1] ?? 0);
  return ((pages('Pages free') + pages('Pages inactive') + pages('Pages purgeable')) * page) / 1e9;
}

const tell = (text) => {
  mkdirSync(LOGS, { recursive: true });
  appendFileSync(
    path.join(LOGS, 'keystone.log'),
    `${new Date().toTimeString().slice(0, 8)}  lanes: ${text}\n`,
  );
  appendFileSync(
    path.join(LOGS, 'agents.jsonl'),
    `${JSON.stringify({ t: new Date().toISOString(), agent: 'claude', kind: 'action', text: `lanes: ${text}` })}\n`,
  );
};

/** Wait until the lane can start, then hold it for pid. */
export async function acquire(lane, pid, what) {
  let said = '';
  for (;;) {
    const why = blocker(lane, held(), freeGB());
    if (!why) break;
    if (why.startsWith('unknown')) throw new Error(why);
    if (why !== said) tell(`${what} waits: ${(said = why)}`);
    await new Promise((r) => setTimeout(r, 15000));
  }
  writeFileSync(
    path.join(DIR, `${lane}.json`),
    JSON.stringify({ pid, what, since: new Date().toISOString() }),
  );
  tell(`${lane} lane taken by ${what}`);
}

export function release(lane) {
  rmSync(path.join(DIR, `${lane}.json`), { force: true });
  tell(`${lane} lane released`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [command, lane, ...rest] = process.argv.slice(2);
  if (command === 'status') {
    const h = held();
    console.log(`free ${freeGB().toFixed(1)} GB`);
    for (const l of Object.keys(LANES))
      console.log(`${l.padEnd(8)} ${h[l] ? `held by ${h[l].what} since ${h[l].since}` : 'free'}`);
  } else if (command === 'run' && rest[0] === '--') {
    const what = rest.slice(1).join(' ').slice(0, 80);
    await acquire(lane, process.pid, what);
    const child = spawn(rest[1], rest.slice(2), { stdio: 'inherit' });
    const stop = () => child.kill('SIGTERM');
    process.on('SIGINT', stop).on('SIGTERM', stop);
    child.on('exit', (code) => {
      release(lane);
      process.exit(code ?? 1);
    });
  } else if (command === 'acquire' && lane) {
    const pid = rest.includes('--pid') ? Number(rest[rest.indexOf('--pid') + 1]) : process.ppid;
    await acquire(lane, pid, rest.includes('--what') ? rest[rest.indexOf('--what') + 1] : `pid ${pid}`);
  } else if (command === 'release' && lane) release(lane);
  else {
    console.error(
      'usage: node scripts/lanes.mjs run <lane> -- <command...> | acquire <lane> [--pid n] | release <lane> | status',
    );
    process.exit(2);
  }
}
