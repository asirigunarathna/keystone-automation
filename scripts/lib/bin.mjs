/**
 * Commands run by absolute path, never looked up through PATH: Node is the running binary,
 * package CLIs (Playwright, Prettier, ESLint) resolve inside the project's node_modules and run
 * on that Node, and system tools (git, gh) come from fixed install directories.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { projectRoot } from './project.mjs';

/** The Node binary running this script. */
export const nodeBin = process.execPath;

const SYSTEM_DIRS =
  process.platform === 'win32'
    ? ['C:\\Program Files\\Git\\cmd', 'C:\\Program Files\\GitHub CLI', 'C:\\Windows\\System32']
    : ['/usr/bin', '/bin', '/usr/local/bin', '/opt/homebrew/bin'];

/** Absolute path of a system tool from the fixed install directories. */
export function tool(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  for (const dir of SYSTEM_DIRS) {
    const file = path.join(dir, exe);
    if (existsSync(file)) return file;
  }
  throw new Error(`${name} is not installed in ${SYSTEM_DIRS.join(', ')}`);
}

function manifestOf(pkg, require) {
  try {
    return require.resolve(`${pkg}/package.json`);
  } catch {
    // Packages whose exports hide package.json: walk up from the entry point.
    let dir = path.dirname(require.resolve(pkg));
    while (!existsSync(path.join(dir, 'package.json'))) dir = path.dirname(dir);
    return path.join(dir, 'package.json');
  }
}

/** Absolute path of a package's CLI script, resolved from the project (the client's node_modules in a client framework). */
export function packageBin(pkg, bin = pkg.split('/').pop()) {
  const require = createRequire(path.join(projectRoot, 'package.json'));
  const manifest = manifestOf(pkg, require);
  const { bin: bins } = JSON.parse(readFileSync(manifest, 'utf8'));
  // A string bin is the one command named after the package.
  const rel = typeof bins === 'string' ? (bin === pkg.split('/').pop() ? bins : undefined) : bins?.[bin];
  if (!rel) throw new Error(`${pkg} has no "${bin}" command`);
  return path.join(path.dirname(manifest), rel);
}

/** npm's own CLI script for this Node: the npm running the script, else the one installed beside Node. */
export function npmCli(env = process.env, execPath = process.execPath, exists = existsSync) {
  const dir = path.dirname(execPath);
  // Beside Node first; then the fixed system prefixes, where Homebrew installs npm apart from the
  // Cellar's node binary (a script started outside npm run has no npm_execpath). Never PATH.
  const found = [
    env.npm_execpath,
    path.join(dir, '../lib/node_modules/npm/bin/npm-cli.js'),
    path.join(dir, 'node_modules/npm/bin/npm-cli.js'),
    '/opt/homebrew/lib/node_modules/npm/bin/npm-cli.js',
    '/usr/local/lib/node_modules/npm/bin/npm-cli.js',
  ].find((f) => f?.endsWith('npm-cli.js') && exists(f));
  if (!found) throw new Error('npm is not installed beside Node');
  return found;
}

/**
 * Absolute path of Bun (AI-DLC's hooks and tools run on it): the running binary when Keystone itself
 * runs on Bun, else Bun's own install directory, else the fixed system directories. Never PATH.
 */
export function bunBin(env = process.env, execPath = process.execPath) {
  if (path.basename(execPath).startsWith('bun')) return execPath;
  const home = env.BUN_INSTALL ?? path.join(os.homedir(), '.bun');
  const own = path.join(home, 'bin', process.platform === 'win32' ? 'bun.exe' : 'bun');
  return existsSync(own) ? own : tool('bun');
}

/** Arguments to run a package CLI on this Node: spawnSync(nodeBin, packageArgs('prettier', 'prettier', ['--write', f])). */
export const packageArgs = (pkg, bin, args) => [packageBin(pkg, bin), ...args];
