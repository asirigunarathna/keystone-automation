/**
 * Exports a standalone, pruned test harness for one client: core + the modules and adapters
 * listed in clients/<name>/keystone.json + that client's folder. Nothing else from the IP repo
 * (other modules, other clients, IP history, internal docs) is copied.
 *
 *   npm run client:export -- <name> <target-dir> [--framework-only]
 *
 * --framework-only refreshes the framework in an existing client repo and leaves clients/<name>
 * untouched, so work the client has done since the first export is kept.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { composeIndex } from './lib/compose-index.mjs';

const [name, targetArg, ...flags] = process.argv.slice(2);
const frameworkOnly = flags.includes('--framework-only');
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

if (!name || !targetArg) fail('Usage: npm run client:export -- <name> <target-dir> [--framework-only]');

const root = path.resolve(import.meta.dirname, '..');
const target = path.resolve(targetArg);
const clientDir = path.join(root, 'clients', name);

if (!existsSync(clientDir)) fail(`No client folder at clients/${name}`);
if (target === root || target.startsWith(root + path.sep)) fail('Target must be outside the IP repo');

const manifest = JSON.parse(readFileSync(path.join(clientDir, 'keystone.json'), 'utf8'));
const modules = manifest.modules ?? [];
const adapters = ['reporters/agent-summary', ...(manifest.adapters ?? [])];

for (const m of modules) {
  if (!existsSync(path.join(root, 'src/modules', m))) fail(`Unknown module "${m}" in keystone.json`);
}
for (const a of adapters) {
  const base = path.join(root, 'src/adapters', a);
  if (!existsSync(base) && !existsSync(`${base}.ts`)) fail(`Unknown adapter "${a}" in keystone.json`);
}

const SHARED = [
  '.dockerignore',
  '.editorconfig',
  '.env.example',
  '.githooks',
  '.github/workflows/ci.yml',
  '.github/dependabot.yml',
  '.github/pull_request_template.md',
  '.gitignore',
  '.nvmrc',
  '.prettierignore',
  '.prettierrc',
  'AGENTS.md',
  'Containerfile',
  'compose/sut.example.yaml',
  'docs/adr/0010-local-first-execution.md',
  'docs/execution.md',
  'docs/agents.md',
  'docs/api-layers.md',
  'docs/contributing.md',
  'docs/extending.md',
  'docs/glossary.md',
  'docs/known-failures.md',
  'docs/locator-strategy.md',
  'docs/sustainability.md',
  'docs/test-data-policy.md',
  'eslint.config.mjs',
  'package-lock.json',
  'playwright.config.ts',
  'scripts/api-client.mjs',
  'scripts/api-impact.mjs',
  'scripts/container.mjs',
  'scripts/ks.mjs',
  'scripts/failures.mjs',
  'scripts/gate.mjs',
  'scripts/import-results.mjs',
  'scripts/mcp-server.mjs',
  'scripts/ui.mjs',
  'scripts/flaky.mjs',
  'scripts/known-failures.mjs',
  'scripts/locator-report.mjs',
  'scripts/pii-check.mjs',
  'scripts/rules-doc.mjs',
  'scripts/setup-hooks.mjs',
  'scripts/platform.mjs',
  'scripts/record.mjs',
  'scripts/skills.mjs',
  'scripts/sut.mjs',
  'skills',
  'scripts/test-trigger.mjs',
  'scripts/trends.mjs',
  'src/core',
  'src/runner',
  'tests/core',
  'tsconfig.json',
];

mkdirSync(target, { recursive: true });

// Framework-owned paths are replaced wholesale so retired or deselected modules disappear.
for (const owned of ['src', 'tests/core']) rmSync(path.join(target, owned), { recursive: true, force: true });

const copy = (rel) => cpSync(path.join(root, rel), path.join(target, rel), { recursive: true });
SHARED.forEach(copy);
modules.forEach((m) => copy(`src/modules/${m}`));
for (const a of adapters)
  copy(existsSync(path.join(root, 'src/adapters', a)) ? `src/adapters/${a}` : `src/adapters/${a}.ts`);
// Notifiers share one message format.
if (adapters.some((a) => a.startsWith('notifiers/'))) copy('src/adapters/notifiers/message.ts');
if (!frameworkOnly) copy(`clients/${name}`);
// A generated pipeline (clients/<name>/ci/) belongs at the client repo root.
const ciDir = path.join(root, 'clients', name, 'ci');
if (existsSync(ciDir)) for (const f of readdirSync(ciDir)) cpSync(path.join(ciDir, f), path.join(target, f));

writeFileSync(path.join(target, 'src/index.ts'), composeIndex(modules));
// The runner bridge imports src/adapters to register them; list only the registry adapters that were copied.
const registered = adapters.filter((a) => existsSync(path.join(root, 'src/adapters', a, 'index.ts')));
writeFileSync(
  path.join(target, 'src/adapters/index.ts'),
  `/** Shared adapters selected in keystone.json. Importing this registers them. */\n${registered
    .map((a) => `export * from './${a}';\n`)
    .join('')}${registered.length ? '' : 'export {};\n'}`,
);

const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
delete pkg.scripts['new:client'];
delete pkg.scripts['client:export'];
delete pkg.scripts.board;
delete pkg.scripts.roadmap;
pkg.name = `${name}-test-automation`;
pkg.description = `Test automation for ${name}, built on Keystone.`;
writeFileSync(path.join(target, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);

writeFileSync(
  path.join(target, '.env.example'),
  readFileSync(path.join(root, '.env.example'), 'utf8').replace(/^CLIENT=.*$/m, `CLIENT=${name}`),
);

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const core = readFileSync(path.join(root, 'src/core/version.ts'), 'utf8').match(
  /CORE_API_VERSION = '([^']+)'/,
)?.[1];
const lock = {
  keystoneVersion: pkg.version,
  coreApiVersion: core,
  sourceBranch: git('rev-parse', '--abbrev-ref', 'HEAD'),
  sourceCommit: git('rev-parse', '--short', 'HEAD'),
  modules,
  adapters,
};
// Licence and notice in every delivery (#57, docs/engagement/delivery-terms.md).
const owner = (() => {
  try {
    return git('config', 'user.name') || 'the Keystone owner';
  } catch {
    return 'the Keystone owner'; // CI runners have no git identity
  }
})();
const year = String(new Date().getFullYear());
writeFileSync(
  path.join(target, 'LICENSE'),
  readFileSync(path.join(root, 'templates/LICENSE-keystone.txt'), 'utf8')
    .replaceAll('{{OWNER}}', owner)
    .replaceAll('{{YEAR}}', year),
);
writeFileSync(
  path.join(target, 'NOTICE'),
  `Built on Keystone ${pkg.version} (core API ${core}) — Copyright (c) ${year} ${owner}.\nFramework files are licensed under LICENSE; clients/${name}/ belongs to ${name}.\n`,
);
writeFileSync(path.join(target, 'keystone.lock.json'), `${JSON.stringify(lock, null, 2)}\n`);

if (!existsSync(path.join(target, 'README.md'))) {
  writeFileSync(
    path.join(target, 'README.md'),
    `# ${name} test automation\n\nBuilt on Keystone ${pkg.version} (core API ${core}). Modules: ${modules.join(', ') || 'none'}.\n\n` +
      'Runs happen locally first ([docs/execution.md](docs/execution.md)); your CI runs only the shared gates.\n\n' +
      '```bash\nnpm ci\nnpx playwright install chromium         # native runs\nnpm run verify                          # format, lint, typecheck, tests\n' +
      'cp compose/sut.example.yaml compose/sut.yaml   # describe your systems under test, then:\nnpm run sut:up && npm run test:container       # CI-identical run in a container\n```\n\n' +
      `Client code lives in \`clients/${name}\`. Framework code (\`src/\`, \`tests/core\`) is refreshed from Keystone; do not edit it here.\n`,
  );
}

console.log(`Exported ${name} → ${target} (modules: ${modules.join(', ') || 'none'})`);
console.log('Next: cd into the target, npm ci && npm run verify, then commit there.');
