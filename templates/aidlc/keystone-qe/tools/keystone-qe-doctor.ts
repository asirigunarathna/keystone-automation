// keystone-qe doctor checks: read-only, deterministic; prints the AI-DLC plugin doctor JSON.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
const harnessDir = process.env.AIDLC_HARNESS_DIR ?? '.claude';
const harnessRoot = join(projectDir, harnessDir);
const sync =
  "Run `aidlc engine plugin sync` (or the plugin's hooks/compose.ts) to compose keystone-qe again.";
const SENSORS = ['testability', 'traceability', 'test-design', 'release-gate', 'performance'];

const installed = (rel: string, severity: 'error' | 'advisory') => ({
  pass: existsSync(join(harnessRoot, rel)),
  label: `${rel} installed`,
  fix: sync,
  severity,
});

const checks = [
  {
    pass: existsSync(
      join(projectDir, 'node_modules', '.bin', process.platform === 'win32' ? 'keystone.cmd' : 'keystone'),
    ),
    label: 'Keystone runtime installed in this project',
    fix: "Install the project's dependencies (npm install); the Keystone runtime is a dev dependency of the client framework. Without it the keystone-qe sensors report unavailable.",
    severity: 'error' as const,
  },
  ...SENSORS.flatMap((s) => [
    installed(`sensors/aidlc-keystone-qe-${s}.md`, 'error'),
    installed(`tools/aidlc-sensor-keystone-qe-${s}.ts`, 'error'),
  ]),
  installed('scopes/keystone-qe-tdd.md', 'advisory'),
  installed('agents/keystone-qe-test-architect-agent.md', 'advisory'),
];

process.stdout.write(`${JSON.stringify({ checks })}\n`);
