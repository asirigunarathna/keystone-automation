// aidlc-sensor-keystone-qe-traceability.ts — keystone-qe sensor worker.
//
// AI-DLC runs a sensor's worker from the harness tools folder and appends --stage <slug> and
// --output-path <file>. This worker hands both to the project's own Keystone, which prints the
// verdict ({ pass, findings_count, findings, reason }) as one JSON line; it exits 0 whatever the
// verdict, and 127 when the project has no Keystone (AI-DLC records the check as unavailable).
// Self-contained: no import of the framework's libraries.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const SENSOR = 'traceability';

export function main(argv: string[]): void {
  const project = process.env.AIDLC_PROJECT_DIR ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  const windows = process.platform === 'win32';
  const bin = join(project, 'node_modules', '.bin', windows ? 'keystone.cmd' : 'keystone');
  if (!existsSync(bin)) {
    process.stderr.write(
      `keystone-qe: no Keystone in ${project} (node_modules/.bin/keystone); run npm install\n`,
    );
    process.exitCode = 127;
    return;
  }
  const res = spawnSync(bin, ['aidlc-sensor', SENSOR, ...argv], {
    cwd: project,
    encoding: 'utf-8',
    shell: windows,
  });
  const line = (res.stdout ?? '')
    .trim()
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .pop();
  if (res.status !== 0 || !line) {
    process.stderr.write(
      `keystone-qe: keystone aidlc-sensor ${SENSOR} failed: ${res.stderr ?? res.error ?? ''}\n`,
    );
    process.exitCode = res.status && res.status !== 0 ? res.status : 1;
    return;
  }
  process.stdout.write(`${line}\n`);
}

if (import.meta.main) main(process.argv.slice(2));
