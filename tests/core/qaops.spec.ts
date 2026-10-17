import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { pipelineHealth } from '../../src/adapters/reporters/agent-summary';
import { PROJECT_ROOT } from '../../src/core';

// QAOps operating model (#532, EVC-7): every generated framework carries its loop, RACI, pipeline
// health and first charter; every run summary shows the health of the last runs.
test('every generated framework carries its QAOps page from the profile', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-qaops-'));
  try {
    const res = spawnSync(
      process.execPath,
      ['scripts/generate-client.mjs', '--profile', 'catalogue/profile.example.json', '--out', out],
      { cwd: PROJECT_ROOT, encoding: 'utf8' },
    );
    expect(res.status, res.stderr).toBe(0);
    const page = fs.readFileSync(path.join(out, 'acme/QAOPS.md'), 'utf8');
    expect(page).toContain('Operating model: **embedded**; strategy owner QA lead');
    expect(page).toContain('| Release decision | I | R | C | A |');
    expect(page).toContain('## Pipeline health');
    expect(page).toContain('Owner QA lead, 60 minutes: explore checkout');
    expect(page).toContain('- escaped-defects: no critical per release (QA lead)');
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('pipeline health summarises this client’s last runs, the current one included', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-health-'));
  try {
    const run = (client: string, status: string, minutes: number, flaky: number) =>
      JSON.stringify({ client, status, durationMs: minutes * 60_000, counts: { flaky } });
    expect(pipelineHealth(dir, 'acme', { status: 'passed', durationMs: 60_000, flaky: 0 })).toBeUndefined();
    fs.writeFileSync(
      path.join(dir, 'history.jsonl'),
      [run('acme', 'passed', 2, 0), run('other', 'failed', 9, 5), run('acme', 'failed', 4, 2)].join('\n'),
    );
    expect(pipelineHealth(dir, 'acme', { status: 'passed', durationMs: 3 * 60_000, flaky: 1 })).toBe(
      'Pipeline health (last 3 runs): 2/3 passed · 1 flaky cases per run · median 3 min',
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
