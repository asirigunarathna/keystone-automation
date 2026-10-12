/**
 * Adoption (#569): detect what the client already has, map it to the capabilities in their profile,
 * port their existing suites into this framework as peers, and install only what is missing.
 * Detection is read-only; every port and install step is shown and runs only when confirmed.
 *
 *   npx keystone adopt --repo <dir> [--repo <dir>]... [--port] [--install] [--yes] [--only <names>]
 *
 * Without --port or --install it only reports. --yes confirms every step (CI, scripted runs).
 * Writes reports/adoption.{md,json}; a port adds suites/<runner>/<repo>/ and package scripts
 * suite:<name> (run in the tool, results into the Keystone summary) and suites (all of them).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { findSuites, installPlan, mapCapabilities, portPlan } from './lib/adopt.mjs';
import { nodeBin, npmCli, tool } from './lib/bin.mjs';
import { detectRepo, listFiles } from './lib/detect.mjs';
import { projectRoot as root } from './lib/project.mjs';

const argv = process.argv.slice(2);
const all = (n) => argv.flatMap((a, i) => (a === `--${n}` ? [argv[i + 1]] : []));
const json = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);
const repos = all('repo').map((r) => path.resolve(r));
if (!repos.length) {
  console.error('adopt: name the client repositories to read with --repo <dir> (one or more)');
  process.exit(2);
}

const capabilitiesFile = [
  path.join(import.meta.dirname, 'data/capabilities.json'),
  path.join(import.meta.dirname, '../catalogue/capabilities.json'),
].find(existsSync);
const capabilities = json(capabilitiesFile, { capabilities: [] }).capabilities;
const profile = json(path.join(root, 'profile.json'), {});
const wants = profile.wants ?? [];

// Detection: repositories (read-only) and the machine's toolchains.
// The framework is where suites are ported to: its tools count, its own cases are not ported.
const detected = repos.filter((dir) => dir !== root).map((dir) => detectRepo(dir));
const framework = detectRepo(root);
const tools = [...detected, framework]
  .flatMap((r) => r.tools.map((t) => ({ ...t, evidence: `${r.name}/${t.evidence}` })))
  .filter((t) => t.tool !== 'Keystone');
const probe = (cmd, args) => {
  let bin;
  try {
    bin = tool(cmd);
  } catch {
    return null;
  }
  // Some tools (java) print their version on stderr.
  const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 15000 });
  if (r.status !== 0) return null;
  return `${r.stdout}${r.stderr}`.trim().split('\n')[0] || 'present';
};
const androidHome = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
const toolchains = {
  node: process.version,
  docker: probe('docker', ['version', '--format', '{{.Server.Version}}']),
  java: probe('java', ['-version']) ?? null,
  'android-sdk': androidHome && existsSync(path.join(androidHome, 'platform-tools')) ? androidHome : null,
  xcode: process.platform === 'darwin' ? probe('xcodebuild', ['-version']) : null,
  k6: probe('k6', ['version']),
  jmeter: probe('jmeter', ['--version']),
  robotframework: probe('robot', ['--version']),
  pytest: probe('pytest', ['--version']),
};

const mapping = mapCapabilities(wants, tools, capabilities);
const suites = repos.flatMap((dir) => {
  const files = listFiles(dir);
  const read = (f) => {
    try {
      return readFileSync(path.join(dir, f), 'utf8');
    } catch {
      return '';
    }
  };
  // A Keystone framework's own cases are already in Keystone: nothing to port from it.
  if (dir === root || existsSync(path.join(dir, 'keystone.json'))) return [];
  return findSuites(path.basename(dir), files, read).map((s) => ({ ...s, dir }));
});
const ports = portPlan(suites).map((p, i) => ({ ...p, sourceDir: suites[i].dir }));
const pkgFile = path.join(root, 'package.json');
const pkg = json(pkgFile, {});
const iosWanted = (profile.systems ?? []).some((s) => s.kind === 'mobile' && /ios/i.test(JSON.stringify(s)));
const installs = installPlan({
  mapping,
  ports,
  toolchains,
  devDependencies: { ...pkg.dependencies, ...pkg.devDependencies },
  platform: process.platform,
  iosWanted,
});

const md = [
  `# Adoption — ${profile.client ?? path.basename(root)}`,
  '',
  `${new Date().toISOString().slice(0, 10)} · read ${detected.map((r) => `${r.name} (${r.files} files)`).join(', ')} · read-only`,
  '',
  '## Capabilities and the tools that serve them',
  '',
  '| Capability | Tool | Source | Evidence |',
  '| --- | --- | --- | --- |',
  ...mapping.map(
    (m) =>
      `| ${m.capability} | ${m.use ?? '—'}${m.peers.length ? `; peers: ${m.peers.map((p) => p.tool).join(', ')}` : ''} | ${m.source} | ${[m.evidence, ...m.peers.map((p) => p.evidence)].filter(Boolean).join('; ') || '—'} |`,
  ),
  '',
  '## Existing suites to port',
  '',
  ...(ports.length
    ? ports.map(
        (p) =>
          `- ${p.name}: ${p.tool} from ${p.from} → ${p.to} (${p.files.length} files); \`npm run suite:${p.name}\`; results ${p.results}`,
      )
    : ['- None found outside Keystone.']),
  '',
  '## Toolchains on this machine',
  '',
  ...Object.entries(toolchains).map(([k, v]) => `- ${k}: ${v ?? 'not found'}`),
  '',
  '## To install',
  '',
  ...(installs.filter((s) => !s.present).length
    ? installs.filter((s) => !s.present).map((s) => `- ${s.what} — ${s.why}: \`${s.command}\``)
    : ['- Nothing: everything needed is in place.']),
  '',
].join('\n');
mkdirSync(path.join(root, 'reports'), { recursive: true });
writeFileSync(path.join(root, 'reports/adoption.md'), md);
writeFileSync(
  path.join(root, 'reports/adoption.json'),
  `${JSON.stringify({ at: new Date().toISOString(), repos: detected.map((r) => r.name), mapping, ports, toolchains, installs }, null, 2)}\n`,
);
console.log(md);

// Execution: each step shown and confirmed.
const yes = argv.includes('--yes');
// --only <runner or tool,...> limits execution to those ports and installs (scripted runs).
const only = all('only').flatMap((v) => v.split(','));
const picked = (...names) => !only.length || names.some((n) => only.includes(n));
const rl =
  yes || !process.stdin.isTTY ? null : createInterface({ input: process.stdin, output: process.stdout });
const confirm = async (q) => {
  if (yes) return true;
  if (!rl) {
    console.log(`skipped (not confirmed; pass --yes to run without asking): ${q}`);
    return false;
  }
  return /^y(es)?$/i.test((await rl.question(`${q} [y/N] `)).trim());
};
if (argv.includes('--port') && ports.length) {
  const scripts = { ...pkg.scripts };
  for (const p of ports.filter((x) => picked(x.runner, x.name))) {
    if (!(await confirm(`Port ${p.name} (${p.files.length} files) to ${p.to}?`))) continue;
    for (const f of p.files) {
      mkdirSync(path.dirname(path.join(root, p.to, f)), { recursive: true });
      cpSync(path.join(p.sourceDir, f), path.join(root, p.to, f));
    }
    scripts[`suite:${p.name}`] = p.script;
    console.log(`ported ${p.name} → ${p.to}`);
  }
  const ported = Object.keys(scripts).filter((k) => k.startsWith('suite:'));
  if (ported.length) scripts.suites = ported.map((k) => `npm run ${k}`).join('; ');
  pkg.scripts = scripts;
  writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
}
if (argv.includes('--install')) {
  for (const s of installs.filter((x) => !x.present && picked(x.what))) {
    if (s.kind !== 'npm') {
      console.log(
        `install yourself (needs your machine's package manager or admin rights): ${s.what} — ${s.command}`,
      );
      continue;
    }
    if (!(await confirm(`Install ${s.what} (${s.why}): ${s.command}?`))) continue;
    execFileSync(
      nodeBin,
      [npmCli(), 'install', '--save-dev', '--no-audit', '--no-fund', s.command.split(' ').pop()],
      {
        cwd: root,
        stdio: 'inherit',
      },
    );
  }
}
rl?.close();
