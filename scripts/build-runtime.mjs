/**
 * Builds the Keystone library (#33, ADR 0015): src → dist/runtime as compiled JavaScript with type
 * declarations, internal path aliases rewritten, and a package manifest for @keystone/runtime.
 * `--pack` also writes the tarball (dist/keystone-runtime-<version>.tgz) for local installs.
 *
 *   npm run build:runtime [-- --pack]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist/runtime');
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });
run('npx', ['tsc', '-p', 'tsconfig.build.json']);
run('npx', ['tsc-alias', '-p', 'tsconfig.build.json']);

const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const deps = (names) =>
  Object.fromEntries(
    names
      .filter((n) => pkg.dependencies?.[n] ?? pkg.devDependencies?.[n])
      .map((n) => [n, pkg.dependencies?.[n] ?? pkg.devDependencies?.[n]]),
  );
const manifest = {
  name: '@keystone/runtime',
  version: pkg.version,
  description: 'Keystone test automation library: core, modules, adapters and runner (ADR 0015).',
  license: 'SEE LICENSE IN LICENSE',
  main: 'index.js',
  types: 'index.d.ts',
  exports: {
    '.': { types: './index.d.ts', default: './index.js' },
    './playwright': { types: './runner/config.d.ts', default: './runner/config.js' },
    './package.json': './package.json',
  },
  // For consumers on classic "node" module resolution, which ignores "exports" for types.
  typesVersions: { '*': { playwright: ['runner/config.d.ts'] } },
  peerDependencies: deps(['@playwright/test']),
  dependencies: deps(['zod', 'dotenv', 'pngjs', '@axe-core/playwright']),
};
writeFileSync(path.join(out, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(
  path.join(out, 'LICENSE'),
  readFileSync(path.join(root, 'templates/LICENSE-keystone.txt'), 'utf8'),
);
console.log(`built @keystone/runtime ${pkg.version} → ${path.relative(root, out)}`);
if (process.argv.includes('--pack')) run('npm', ['pack', '--pack-destination', '..'], out);
