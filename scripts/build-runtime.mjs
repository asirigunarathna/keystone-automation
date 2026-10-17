/**
 * Builds the Keystone library (#33, ADR 0015): src → dist/runtime as compiled JavaScript with type
 * declarations, internal path aliases rewritten, and a package manifest for @keystone/runtime.
 * `--pack` also writes the tarball (dist/keystone-runtime-<version>.tgz) for local installs.
 * A locked build (ADR 0016) minifies scripts with names kept, ships no source maps and writes
 * build-info.json with the licence public keys, so runs need a valid client licence. Rules and
 * catalogue data ship sealed in ip.sealed (ADR 0022), never as readable files. The lock ships
 * from 1.0.0 (owner decision 2026-10-10): package.json keystoneRuntime.locked switches it on;
 * `--lock` forces it for CI checks. `--test-public-key <pem>` adds a throwaway key (kid "test") for
 * CI; never used to publish.
 *
 *   npm run build:runtime [-- --pack] [-- --lock --test-public-key <pem>]
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { nodeBin, npmCli, packageArgs } from './lib/bin.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist/runtime');
/** Catalogue files the runtime and its client tools read (KPIs, assessment placement and health). */
const SEALED_CATALOGUE = ['kpis.json', 'landscape.json', 'capabilities.json', 'market/tool-health.json'];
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
    // Cypress bridge (#72): the plugin for cypress.config and the support commands (cy.step, cy.metric).
    './cypress': { types: './runner/cypress.d.ts', default: './runner/cypress.js' },
    './cypress/support': { types: './runner/cypress-support.d.ts', default: './runner/cypress-support.js' },
    // Lint preset for client test code (#406); its plugins are the client repo's devDependencies.
    './eslint': './lint/client.mjs',
    './package.json': './package.json',
  },
  // For consumers on classic "node" module resolution, which ignores "exports" for types.
  typesVersions: {
    '*': {
      playwright: ['runner/config.d.ts'],
      cypress: ['runner/cypress.d.ts'],
      'cypress/support': ['runner/cypress-support.d.ts'],
    },
  },
  peerDependencies: deps(['@playwright/test']),
  dependencies: deps(['zod', 'dotenv', 'pngjs', '@axe-core/playwright', '@modelcontextprotocol/sdk']),
  bin: { keystone: 'cli/keystone.mjs' },
};
writeFileSync(path.join(out, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
// The client-side tools (npx keystone <tool>); generator, packs and deliveries stay in the IP repo.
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
  'adopt',
  'api-collection',
  'aidlc',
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
  'adopt',
  'market',
  'catalogue-data',
  'api-collection',
  'aidlc-sensors',
])
  copyFileSync(path.join(root, `scripts/lib/${lib}.mjs`), path.join(out, `cli/lib/${lib}.mjs`));
// Sealed IP (ADR 0022): the rule base and the catalogue data the runtime and its tools read ship as
// one sealed file, never as readable rule or catalogue files.
const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const sealedIp = {
  rules: Object.fromEntries(
    readdirSync(path.join(root, 'rules'))
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => [f, readJson(`rules/${f}`)]),
  ),
  catalogue: Object.fromEntries(SEALED_CATALOGUE.map((f) => [path.basename(f), readJson(`catalogue/${f}`)])),
};
const { sealIp } = createRequire(import.meta.url)(path.join(out, 'core/ip.js'));
writeFileSync(path.join(out, 'ip.sealed'), sealIp(sealedIp, pkg.version));
// The keystone-qe AI-DLC plugin (#607), written into a client repository by `keystone aidlc init`.
cpSync(path.join(root, 'templates/aidlc'), path.join(out, 'cli/data/aidlc'), { recursive: true });
// Swagger 2.0 conversion (#465), shared by the API layers and the typed-client generator.
copyFileSync(path.join(root, 'scripts/lib/openapi3.mjs'), path.join(out, 'cli/lib/openapi3.mjs'));
mkdirSync(path.join(out, 'lint'), { recursive: true });
copyFileSync(path.join(root, 'templates/lint/client.mjs'), path.join(out, 'lint/client.mjs'));
copyFileSync(path.join(root, 'templates/cli/keystone.mjs'), path.join(out, 'cli/keystone.mjs'));
// Every build minifies its shipped scripts (ADR 0022); top-level names stay for supportable stack traces;
// the locked build (ADR 0016) adds the licence check. No source maps; the licence public keys are embedded.
const locked = pkg.keystoneRuntime?.locked === true || process.argv.includes('--lock');
const { transformSync } = await import('esbuild');
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
for (const file of walk(out)) {
  if (file.endsWith('.map')) rmSync(file);
  else if (/\.(m?js)$/.test(file)) {
    const { code } = transformSync(readFileSync(file, 'utf8'), {
      loader: 'js',
      minify: true,
      // No keepNames: its helper would be serialised into functions Playwright runs in the
      // browser (page.evaluate) and fail there. Top-level and exported names stay in transform mode.
      keepNames: false,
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
