import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const run = (history: string, extra: string[] = []) =>
  spawnSync('node', [path.join(PROJECT_ROOT, 'scripts/flaky.mjs'), '--history', history, ...extra], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
  });

test.describe('flaky detector (#109)', () => {
  test('lists cases that passed only on retry in at least --min recent runs', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-flaky-'));
    const history = path.join(dir, 'history.jsonl');
    const entry = (unstable: { key: string; outcome: string }[]) =>
      JSON.stringify({ client: 'demo', unstable });
    fs.writeFileSync(
      history,
      [
        entry([
          { key: 'a.spec.ts:3 A', outcome: 'flaky' },
          { key: 'c.spec.ts:9 C', outcome: 'unexpected' },
        ]),
        entry([
          { key: 'a.spec.ts:3 A', outcome: 'flaky' },
          { key: 'b.spec.ts:5 B', outcome: 'flaky' },
        ]),
        entry([{ key: 'c.spec.ts:9 C', outcome: 'unexpected' }]),
      ].join('\n'),
    );
    const out = run(history, ['--min', '2']);
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('flaky: 1 case(s) over 3 runs');
    expect(fs.readFileSync(path.join(PROJECT_ROOT, 'reports/flaky.md'), 'utf8')).toContain('a.spec.ts:3 A');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('is quiet without history', () => {
    expect(run(path.join(os.tmpdir(), 'none.jsonl')).stdout).toContain('no run history yet');
  });
});
