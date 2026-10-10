/**
 * Builds the Keystone library (#33, ADR 0015): src → dist/runtime as compiled JavaScript with type
 * declarations, internal path aliases rewritten, and a package manifest for @keystone/runtime.
 * `--pack` also writes the tarball (dist/keystone-runtime-<version>.tgz) for local installs.
 *
 *   npm run build:runtime [-- --pack]
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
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
  // Published under the registry's scope (#58); clients import it as @keystone/runtime via an npm alias.
  name: pkg.keystoneRuntime?.package ?? '@keystone/runtime',
  publishConfig: pkg.keystoneRuntime ? { registry: pkg.keystoneRuntime.registry } : undefined,
  version: pkg.version,
  description: 'Keystone test automation library: core, modules, adapters and runner (ADR 0015).',
  license: 'SEE LICENSE IN LICENSE',
  main: 'index.js',
  types: 'index.d.ts',
  exports: {
    '.': { types: './index.d.ts', default: './index.js' },
    './playwright': { types: './runner/config.d.ts', default: './runner/config.js' },
    // Lint preset for client test code (#406); its plugins are the client repo's devDependencies.
    './eslint': './lint/client.mjs',
    './package.json': './package.json',
  },
  // For consumers on classic "node" module resolution, which ignores "exports" for types.
  typesVersions: { '*': { playwright: ['runner/config.d.ts'] } },
  peerDependencies: deps(['@playwright/test']),
  dependencies: deps(['zod', 'dotenv', 'pngjs', '@axe-core/playwright', '@modelcontextprotocol/sdk']),
  bin: { keystone: 'cli/keystone.mjs' },
};
writeFileSync(path.join(out, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
// The client-side tools (npx keystone <tool>); generator, rules, packs and deliveries stay in the IP repo.
const CLI_TOOLS = [
  'gate',
  'trends',
  'flaky',
  'failures',
  'known-failures',
  'defects',
  'kpis',
  'deploy-record',
  'design-check',
  'api-client',
  'import-results',
  'platform',
  'ui',
  'record',
  'locator-report',
  'pii-check',
  'sut',
  'mcp-server',
];
mkdirSync(path.join(out, 'cli/lib'), { recursive: true });
for (const t of CLI_TOOLS)
  copyFileSync(path.join(root, 'scripts', `${t}.mjs`), path.join(out, 'cli', `${t}.mjs`));
copyFileSync(path.join(root, 'scripts/lib/project.mjs'), path.join(out, 'cli/lib/project.mjs'));
mkdirSync(path.join(out, 'lint'), { recursive: true });
copyFileSync(path.join(root, 'templates/lint/client.mjs'), path.join(out, 'lint/client.mjs'));
copyFileSync(path.join(root, 'templates/cli/keystone.mjs'), path.join(out, 'cli/keystone.mjs'));
writeFileSync(
  path.join(out, 'LICENSE'),
  readFileSync(path.join(root, 'templates/LICENSE-keystone.txt'), 'utf8'),
);
console.log(`built @keystone/runtime ${pkg.version} → ${path.relative(root, out)}`);
if (process.argv.includes('--pack')) {
  // A stable file name whatever the registry scope: dist/keystone-runtime-<version>.tgz.
  const packed = execFileSync('npm', ['pack', '--pack-destination', '..'], { cwd: out, encoding: 'utf8' })
    .trim()
    .split('\n')
    .at(-1);
  renameSync(path.join(root, 'dist', packed), path.join(root, 'dist', `keystone-runtime-${pkg.version}.tgz`));
  console.log(`packed dist/keystone-runtime-${pkg.version}.tgz`);
}
