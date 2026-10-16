/**
 * Builds the Keystone library (#33, ADR 0015): src → dist/runtime as compiled JavaScript with type
 * declarations, internal path aliases rewritten, and a package manifest for @keystone/runtime.
 * `--pack` also writes the tarball (dist/keystone-runtime-<version>.tgz) for local installs.
 * A locked build (ADR 0016) minifies scripts with names kept, ships no source maps and writes
 * build-info.json with the licence public keys, so runs need a valid client licence. The lock ships
 * from 1.0.0 (owner decision 2026-10-10): package.json keystoneRuntime.locked switches it on;
 * `--lock` forces it for CI checks. `--test-public-key <pem>` adds a throwaway key (kid "test") for
 * CI; never used to publish.
 *
 *   npm run build:runtime [-- --pack] [-- --lock --test-public-key <pem>]
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { nodeBin, npmCli, packageArgs } from './lib/bin.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist/runtime');
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });
run(nodeBin, packageArgs('typescript', 'tsc', ['-p', 'tsconfig.build.json']));
run(nodeBin, packageArgs('tsc-alias', 'tsc-alias', ['-p', 'tsconfig.build.json']));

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
const runtimeRules = path.join(out, 'rules');
mkdirSync(runtimeRules, { recursive: true });
for (const file of readdirSync(path.join(root, 'rules'))
  .filter((f) => f.endsWith('.json'))
  .sort())
  copyFileSync(path.join(root, 'rules', file), path.join(runtimeRules, file));
// The client-side tools (npx keystone <tool>); generator, packs and deliveries stay in the IP repo.
// The licensed runtime carries the versioned rule data used by its rule engine.
const CLI_TOOLS = [
  'gate',
  'trends',
  'flaky',
  'failures',
  'known-failures',
  'defects',
  'kpis',
  'deploy-record',
  'ci-cleanup',
  'env-config',
  'agents-init',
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
  'assess',
  'evidence',
  'requirements',
  'manual',
  'trace',
];
mkdirSync(path.join(out, 'cli/lib'), { recursive: true });
for (const t of CLI_TOOLS)
  copyFileSync(path.join(root, 'scripts', `${t}.mjs`), path.join(out, 'cli', `${t}.mjs`));
for (const lib of [
  'project',
  'bin',
  'detect',
  'assess-score',
  'forecast',
  'requirement-verdicts',
  'manual',
  'trace-chain',
  'market',
])
  copyFileSync(path.join(root, `scripts/lib/${lib}.mjs`), path.join(out, `cli/lib/${lib}.mjs`));
// The landscape for the assessment's tool placement (#489).
mkdirSync(path.join(out, 'cli/data'), { recursive: true });
copyFileSync(path.join(root, 'catalogue/landscape.json'), path.join(out, 'cli/data/landscape.json'));
copyFileSync(path.join(root, 'catalogue/capabilities.json'), path.join(out, 'cli/data/capabilities.json'));
copyFileSync(
  path.join(root, 'catalogue/market/tool-health.json'),
  path.join(out, 'cli/data/tool-health.json'),
);
// Swagger 2.0 conversion (#465), shared by the API layers and the typed-client generator.
copyFileSync(path.join(root, 'scripts/lib/openapi3.mjs'), path.join(out, 'cli/lib/openapi3.mjs'));
mkdirSync(path.join(out, 'lint'), { recursive: true });
copyFileSync(path.join(root, 'templates/lint/client.mjs'), path.join(out, 'lint/client.mjs'));
copyFileSync(path.join(root, 'templates/cli/keystone.mjs'), path.join(out, 'cli/keystone.mjs'));
// Locked build (ADR 0016): minify every shipped script, keep names for supportable stack traces,
// ship no source maps, embed the licence public keys. Unlocked builds ship as before.
const locked = pkg.keystoneRuntime?.locked === true || process.argv.includes('--lock');
const { transformSync } = await import('esbuild');
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
for (const file of walk(out)) {
  if (file.endsWith('.map')) rmSync(file);
  else if (locked && /\.(m?js)$/.test(file)) {
    const { code } = transformSync(readFileSync(file, 'utf8'), {
      loader: 'js',
      minify: true,
      keepNames: true,
    });
    writeFileSync(file, code);
  }
}
const publicKeys = JSON.parse(readFileSync(path.join(root, 'licence/public-keys.json'), 'utf8'));
const testKey = process.argv.includes('--test-public-key')
  ? { test: readFileSync(process.argv[process.argv.indexOf('--test-public-key') + 1], 'utf8') }
  : {};
writeFileSync(
  path.join(out, 'build-info.json'),
  `${JSON.stringify({ locked, version: pkg.version, publicKeys: { ...publicKeys, ...testKey } }, null, 2)}\n`,
);
writeFileSync(
  path.join(out, 'LICENSE'),
  readFileSync(path.join(root, 'templates/LICENSE-keystone.txt'), 'utf8'),
);
console.log(
  `built @keystone/runtime ${pkg.version} → ${path.relative(root, out)}${locked ? ' (locked)' : ''}`,
);
if (process.argv.includes('--pack')) {
  // A stable file name whatever the registry scope: dist/keystone-runtime-<version>.tgz.
  const packed = execFileSync(nodeBin, [npmCli(), 'pack', '--pack-destination', '..'], {
    cwd: out,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .at(-1);
  renameSync(path.join(root, 'dist', packed), path.join(root, 'dist', `keystone-runtime-${pkg.version}.tgz`));
  console.log(`packed dist/keystone-runtime-${pkg.version}.tgz`);
}
