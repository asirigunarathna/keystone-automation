/**
 * Keystone as the QA/QE plugin of AI-DLC (#607, ADR 0023): any team running the open AI-DLC
 * methodology (awslabs/aidlc-workflows) with any coding agent installs keystone-qe, and every stage
 * gains Keystone's QA/QE steps and deterministic sensors. No cloud or vendor is assumed.
 *
 *   npx keystone aidlc init [--dir aidlc-plugins]          write the keystone-qe plugin into this repository
 *   npx keystone aidlc-sensor <id> --output-path <file>    one sensor's verdict as JSON (AI-DLC contract)
 *       ids: testability, traceability, test-design, release-gate, performance
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { nodeBin } from './lib/bin.mjs';
import {
  performance,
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

if (argv[0] === 'init') {
  const target = path.join(root, opt('dir') ?? 'aidlc-plugins', 'keystone-qe');
  cpSync(PLUGIN, target, { recursive: true });
  console.log(`aidlc: keystone-qe written to ${path.relative(root, target)}; compose it into your AI-DLC install
(aidlc plugin add ${path.relative(root, target)}) and choose the keystone-qe scope.`);
  process.exit(0);
}

// aidlc-sensor <id>: the record folder of the artifact the stage wrote is what the sensor reads.
const id = argv[0];
const output = opt('output-path');
const record = (() => {
  if (!output) return path.join(root, 'aidlc-docs');
  const parts = path.resolve(output).split(path.sep);
  const at = parts.findIndex((p) => p === 'aidlc-docs' || p === 'intents');
  return at >= 0 ? parts.slice(0, at + 1).join(path.sep) : path.dirname(path.resolve(output));
})();
const artifacts = () => files(record, (f) => f.endsWith('.md')).map(read);
const tests = () => files(path.join(root, 'domains'), (f) => /\.spec\.ts$/.test(f)).map(read);
const run = (tool) =>
  spawnSync(nodeBin, [path.join(import.meta.dirname, `${tool}.mjs`)], { cwd: root, encoding: 'utf8' });
const report = (f) =>
  existsSync(path.join(root, 'reports', f)) ? readFileSync(path.join(root, 'reports', f), 'utf8') : '';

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
