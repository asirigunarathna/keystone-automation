/**
 * Keystone as the QA/QE plugin of AI-DLC (#607, ADR 0023): any team running the open AI-DLC
 * methodology (awslabs/aidlc-workflows) with any coding agent installs keystone-qe, and every stage
 * gains Keystone's QA/QE steps and deterministic sensors. No cloud or vendor is assumed.
 *
 *   npx keystone aidlc init [--harness <h>] [--posture tdd] [--dir aidlc-plugins]
 *       write the keystone-qe plugin into this repository; with --harness (claude, kiro, kiro-ide,
 *       codex, cursor, opencode, copilot) and the aidlc command installed, build it for that harness
 *       and compose it into the project; --posture tdd records test-driven development as the
 *       team's Testing Posture (only where the team has not affirmed one)
 *   npx keystone aidlc remove [--harness <h>] [--dir aidlc-plugins]
 *       the undo of init: with --harness switch keystone-qe off in AI-DLC (its contributions are
 *       stripped), then delete the plugin;
 *       the team's Testing Posture in team.md is the team's record and stays
 *   npx keystone qe-check <id> --output-path <file>    one QA/QE check's verdict as JSON, for any
 *       lifecycle framework (AI-DLC and others, #635); aidlc-sensor <id> is the same for AI-DLC
 *       ids: testability, traceability, test-design, release-gate, performance
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { bunBin, nodeBin } from './lib/bin.mjs';
import {
  performance,
  primaryDeliverable,
  releaseGate,
  testability,
  testDesign,
  traceability,
  verdict,
} from './lib/aidlc-sensors.mjs';
import { projectRoot as root } from './lib/project.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const files = (dir, test) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true })
        .map((f) => path.join(dir, String(f)))
        .filter((f) => statSync(f).isFile() && test(f))
    : [];
const read = (f) => ({ file: path.relative(root, f), text: readFileSync(f, 'utf8') });
const print = (v) => {
  process.stdout.write(`${JSON.stringify(v)}\n`);
  process.exit(0);
};

// The installed runtime ships the plugin under cli/data; the Keystone repository under templates.
const PLUGIN = [
  path.join(import.meta.dirname, 'data/aidlc/keystone-qe'),
  path.join(import.meta.dirname, '../templates/aidlc/keystone-qe'),
].find((d) => existsSync(d));

/** Where each harness keeps its AI-DLC engine tree (awslabs/aidlc-workflows harness manifests). */
const HARNESS_DIR = {
  claude: '.claude',
  kiro: '.kiro',
  'kiro-ide': '.kiro',
  codex: '.codex',
  cursor: '.cursor',
  opencode: '.aidlc',
  copilot: '.aidlc',
};
// One field per line: AI-DLC reads `Field: value` lines, so a wrapped value would be cut (#626).
const TDD = [
  'Methodology: TDD',
  'Ordering: for each requirement, write its failing acceptance tests first (keystone-qe-test-design), then implement each testable layer test-first until they pass; refactor with the suite green.',
  "Coverage: Keystone's suites, requirement ledger and release gate decide; the scope's coverage floor still applies.",
].join('\n');

/** Records TDD under ## Testing Posture in the active space's team.md when the section holds no practice yet. */
function setPosture() {
  const cursor = path.join(root, 'aidlc/active-space');
  const space = existsSync(cursor) ? readFileSync(cursor, 'utf8').trim() || 'default' : 'default';
  const team = path.join(root, 'aidlc/spaces', space, 'memory/team.md');
  if (!existsSync(team))
    return `posture: ${path.relative(root, team)} does not exist yet; run aidlc config first, then this command again`;
  const text = readFileSync(team, 'utf8');
  const at = text.indexOf('## Testing Posture');
  if (at < 0) {
    writeFileSync(team, `${text.trimEnd()}\n\n## Testing Posture\n\n${TDD}\n`);
    return `posture: TDD recorded in ${path.relative(root, team)}`;
  }
  const end = text.indexOf('\n## ', at + 1);
  const body = text.slice(at + '## Testing Posture'.length, end < 0 ? undefined : end);
  if (body.replace(/<!--[\s\S]*?-->/g, '').trim())
    return `posture: ${path.relative(root, team)} already records a Testing Posture; left as the team affirmed it`;
  const head = text.slice(0, at + '## Testing Posture'.length);
  writeFileSync(team, `${head}\n\n${TDD}\n${end < 0 ? '' : text.slice(end)}`);
  return `posture: TDD recorded in ${path.relative(root, team)}`;
}

if (argv[0] === 'init') {
  const target = path.join(root, opt('dir') ?? 'aidlc-plugins', 'keystone-qe');
  cpSync(PLUGIN, target, { recursive: true });
  const rel = path.relative(root, target);
  console.log(`aidlc: keystone-qe written to ${rel}`);
  const harness = opt('harness');
  if (harness && !HARNESS_DIR[harness])
    throw new Error(`aidlc: unknown harness "${harness}" (${Object.keys(HARNESS_DIR).join(', ')})`);
  if (harness) {
    // AI-DLC 2.11 composes a plugin that has no host store by building it with the project's own
    // harness tools and running the built plugin's compose hook (docs: harness-engineering, "Kiro
    // (no store)"); engine plugin sync composes only host-installed plugins.
    const built = path.join(target, 'dist', harness);
    const tools = path.join(root, HARNESS_DIR[harness], 'tools');
    const env = { ...process.env, AIDLC_PROJECT_DIR: root, AIDLC_HARNESS_DIR: HARNESS_DIR[harness] };
    if (!existsSync(path.join(tools, 'aidlc-plugin-build.ts'))) {
      console.log(
        `aidlc: no AI-DLC ${harness} install here (${path.relative(root, tools)}); run aidlc config --harness ${harness}, then this command again`,
      );
    } else {
      const bun = (args, extra = {}) =>
        spawnSync(bunBin(), args, { cwd: root, encoding: 'utf8', env: { ...env, ...extra } });
      const build = bun([path.join(tools, 'aidlc-plugin-build.ts'), target, harness, built]);
      if (build.status !== 0) throw new Error(`aidlc: plugin build failed\n${build.stdout}${build.stderr}`);
      const compose = bun([path.join(built, 'hooks/compose.ts')], { AIDLC_PLUGIN_ROOT: built });
      if (compose.status !== 0) throw new Error(`aidlc: compose failed\n${compose.stdout}${compose.stderr}`);
      console.log(
        `aidlc: keystone-qe built for ${harness} and composed; run /aidlc --doctor, then /aidlc keystone-qe-tdd <what to build>`,
      );
    }
  } else {
    console.log(
      'aidlc: add --harness <name> to build and compose it, or see the plugin README for host plugin installs',
    );
  }
  if (opt('posture') === 'tdd') console.log(`aidlc: ${setPosture()}`);
  process.exit(0);
}

if (argv[0] === 'remove') {
  const target = path.join(root, opt('dir') ?? 'aidlc-plugins', 'keystone-qe');
  const rel = path.relative(root, target);
  const harness = opt('harness');
  if (harness && !HARNESS_DIR[harness])
    throw new Error(`aidlc: unknown harness "${harness}" (${Object.keys(HARNESS_DIR).join(', ')})`);
  if (harness) {
    // AI-DLC 2.11 switches a plugin off by selection: its merged contributions are stripped, and
    // re-enabling restores them. Every other plugin stays enabled.
    const engine = path.join(root, HARNESS_DIR[harness], 'tools/aidlc.ts');
    const env = { ...process.env, AIDLC_PROJECT_DIR: root, AIDLC_HARNESS_DIR: HARNESS_DIR[harness] };
    const bun = (args) =>
      spawnSync(bunBin(), [engine, 'engine', 'plugin', ...args], { cwd: root, encoding: 'utf8', env });
    if (!existsSync(engine)) console.log(`aidlc: no AI-DLC ${harness} install here; nothing to switch off`);
    else {
      const others = bun(['list'])
        .stdout.split('\n')
        .slice(1)
        .map((l) => l.split(/\s+/)[0])
        .filter((n) => n && n !== 'keystone-qe');
      const select = bun(['select', ['aidlc', ...others].join(',')]);
      if (select.status !== 0)
        throw new Error(`aidlc: switching keystone-qe off failed\n${select.stdout}${select.stderr}`);
      console.log(
        `aidlc: keystone-qe switched off in the ${harness} harness (enabled: ${['aidlc', ...others].join(', ')})`,
      );
    }
  }
  // Switched off first, then its bytes go: the engine strips what it merged while the plugin is there.
  if (!existsSync(target)) console.log(`aidlc: no keystone-qe at ${rel}; nothing to delete`);
  else {
    rmSync(target, { recursive: true, force: true });
    console.log(`aidlc: keystone-qe deleted from ${rel}`);
  }
  console.log("aidlc: the team's Testing Posture in team.md is the team's record and was left as it is");
  process.exit(0);
}

// aidlc-sensor <id>: the record folder of the artifact the stage wrote is what the sensor reads.
const id = argv[0];
const output = opt('output-path');
const record = (() => {
  if (!output) return path.join(root, 'aidlc-docs');
  const parts = path.resolve(output).split(path.sep);
  // aidlc/spaces/<space>/intents/<record>/…: the one intent's record; legacy aidlc-docs/: the folder.
  const intent = parts.indexOf('intents');
  if (intent >= 0 && parts.length > intent + 2) return parts.slice(0, intent + 2).join(path.sep);
  const legacy = parts.indexOf('aidlc-docs');
  return legacy >= 0 ? parts.slice(0, legacy + 1).join(path.sep) : path.dirname(path.resolve(output));
})();
const artifacts = () => files(record, (f) => f.endsWith('.md')).map(read);
const tests = () => files(path.join(root, 'domains'), (f) => /\.spec\.ts$/.test(f)).map(read);
const run = (tool) =>
  spawnSync(nodeBin, [path.join(import.meta.dirname, `${tool}.mjs`)], { cwd: root, encoding: 'utf8' });
const report = (f) =>
  existsSync(path.join(root, 'reports', f)) ? readFileSync(path.join(root, 'reports', f), 'utf8') : '';

// Report once per stage: on its other deliverables the check passes through, naming where it reports (#626).
if (output && existsSync(output)) {
  const stageDir = path.dirname(path.resolve(output));
  const primary = primaryDeliverable(
    readdirSync(stageDir)
      .filter((f) => statSync(path.join(stageDir, f)).isFile())
      .map((f) => ({ file: f, text: readFileSync(path.join(stageDir, f), 'utf8') })),
  );
  if (primary && primary !== path.basename(output))
    print({ pass: true, findings_count: 0, findings: [], reason: `reported on ${primary}` });
}

switch (id) {
  case 'testability':
    print(testability(artifacts()));
    break;
  case 'traceability':
    print(traceability(artifacts(), tests()));
    break;
  case 'test-design':
    run('design-check');
    print(testDesign(report('design.md')));
    break;
  case 'release-gate':
    run('gate');
    print(releaseGate(report('gate.md')));
    break;
  case 'performance':
    print(performance(JSON.parse(report('keystone-results.json') || '{}')));
    break;
  default:
    print({ ...verdict([`unknown sensor "${id}"`], 'unknown sensor'), pass: false });
}
