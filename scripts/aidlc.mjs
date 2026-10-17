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
 *   npx keystone aidlc-sensor <id> --output-path <file>    one sensor's verdict as JSON (AI-DLC contract)
 *       ids: testability, traceability, test-design, release-gate, performance
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { nodeBin } from './lib/bin.mjs';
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
    const aidlc = (args, env = {}) =>
      spawnSync('aidlc', args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } });
    const built = path.join(target, 'dist', harness);
    if (aidlc(['--version']).error) {
      console.log(`aidlc: the aidlc command is not installed; install AI-DLC (github.com/awslabs/aidlc-workflows),
run aidlc config --harness ${harness}, then this command again, or build and compose by hand:
  aidlc plugin build ${rel} ${harness}
  AIDLC_PLUGIN_ROOT=${path.relative(root, built)} AIDLC_HARNESS_DIR=${HARNESS_DIR[harness]} aidlc engine plugin sync`);
    } else {
      const build = aidlc(['plugin', 'build', target, harness, built]);
      if (build.status !== 0) throw new Error(`aidlc: plugin build failed\n${build.stdout}${build.stderr}`);
      const sync = aidlc(['engine', 'plugin', 'sync'], {
        AIDLC_PLUGIN_ROOT: built,
        AIDLC_PROJECT_DIR: root,
        AIDLC_HARNESS_DIR: HARNESS_DIR[harness],
      });
      if (sync.status !== 0) throw new Error(`aidlc: compose failed\n${sync.stdout}${sync.stderr}`);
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
