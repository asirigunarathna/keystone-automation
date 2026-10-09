import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { loadKpis, loadRules, PROJECT_ROOT } from '../../src/core';

// The generator and its plan check are IP tooling: present in the Keystone repo, absent in client exports.
const lib = path.join(PROJECT_ROOT, 'scripts/lib/plan.mjs');
test.skip(!fs.existsSync(lib), 'generator is not shipped in client exports');

type Gap = { rule: string; level: string; gap: string };
type PlanLib = {
  planGaps: (
    p: object,
    facts: Set<string>,
    applicable: { id: string; level: string }[],
    kpis: { id: string; family: string }[],
  ) => Gap[];
  PLAN_CHECKED_RULES: string[];
};
const load = async () => (await import(pathToFileURL(lib).href)) as PlanLib;

test.describe('profile plan check (#381)', () => {
  test('an empty plan leaves must gaps for the rules that need planning data', async () => {
    const { planGaps } = await load();
    const profile = { domains: [{ name: 'checkout', risk: 'high' }] };
    const gaps = planGaps(profile, new Set(['ui']), loadRules(), loadKpis());
    const rules = new Set(gaps.filter((g) => g.level === 'must').map((g) => g.rule));
    for (const id of ['STR-007', 'STR-008', 'NFR-007', 'REP-009', 'LAY-008', 'DEF-007', 'DEL-006'])
      expect(rules.has(id), id).toBe(true);
    expect(gaps).toContainEqual(
      expect.objectContaining({ rule: 'STR-007', gap: 'high-risk domain checkout has no scored risk' }),
    );
  });

  test('every plan-checked rule names the plan check as its enforcement', async () => {
    const { PLAN_CHECKED_RULES } = await load();
    const rules = loadRules();
    for (const id of PLAN_CHECKED_RULES) {
      const rule = rules.find((r) => r.id === id);
      expect(
        rule?.enforcement.some((e) => e.kind === 'check' && e.ref.includes('#381')),
        id,
      ).toBe(true);
    }
  });

  test('the proving ground passes ks init --strict', () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-'));
    try {
      const run = spawnSync(
        process.execPath,
        [
          path.join(PROJECT_ROOT, 'scripts/generate-client.mjs'),
          '--profile',
          path.join(PROJECT_ROOT, 'clients/proving-ground/profile.json'),
          '--out',
          out,
          '--strict',
        ],
        { encoding: 'utf8' },
      );
      expect(run.status, run.stderr).toBe(0);
      expect(run.stdout).toContain('planning gaps: 0');
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  });
});
