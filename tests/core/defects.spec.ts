import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const tool = path.join(PROJECT_ROOT, 'scripts/defects.mjs');
test.skip(!fs.existsSync(tool), 'defects tool not present');

type Finding = { rule: string; id: string; finding: string };
type DefectsTool = {
  checkDefects: (defects: object[]) => Finding[];
  defectsFileSchema: { parse: (v: unknown) => { defects: object[] } };
};
const load = async () => (await import(pathToFileURL(tool).href)) as DefectsTool;

const base = { title: 'Card payment declined twice', opened: '2026-09-01' };

test.describe('defect record check (#384)', () => {
  test('a complete closed record passes', async () => {
    const { checkDefects, defectsFileSchema } = await load();
    const { defects } = defectsFileSchema.parse({
      defects: [
        {
          ...base,
          id: 'D-1',
          state: 'closed',
          owner: 'QA lead',
          severity: 'high',
          priority: 'p1',
          foundIn: 'system-test',
          introducedIn: 'code',
          rootCause: 'code',
          closed: '2026-09-03',
        },
      ],
    });
    expect(checkDefects(defects)).toEqual([]);
  });

  test('lifecycle, severity and priority, and root-cause gaps are reported against their rules', async () => {
    const { checkDefects, defectsFileSchema } = await load();
    const { defects } = defectsFileSchema.parse({
      defects: [
        { ...base, id: 'D-2', state: 'rejected', severity: 'low', priority: 'p4', foundIn: 'acceptance' },
        { ...base, id: 'D-3', state: 'open', owner: 'Dev lead', foundIn: 'system-test' },
        {
          ...base,
          id: 'D-4',
          state: 'closed',
          owner: 'Dev lead',
          severity: 'critical',
          priority: 'p1',
          foundIn: 'production',
          introducedIn: 'design',
          rootCause: 'design',
          closed: '2026-09-02',
        },
      ],
    });
    const got = checkDefects(defects).map((f) => `${f.rule} ${f.id}: ${f.finding}`);
    expect(got).toEqual([
      'DEF-006 D-2: no owner in state rejected',
      'DEF-006 D-2: rejected without a reason',
      'DEF-007 D-3: no severity (set by testing)',
      'DEF-007 D-3: no priority (set by the business in triage)',
      'DEF-008 D-4: escaped high or critical defect without a blameless review link',
    ]);
  });

  test('a phase introduced after the phase found is impossible', async () => {
    const { checkDefects, defectsFileSchema } = await load();
    const { defects } = defectsFileSchema.parse({
      defects: [
        {
          ...base,
          id: 'D-5',
          state: 'open',
          owner: 'QA lead',
          severity: 'medium',
          priority: 'p3',
          foundIn: 'code',
          introducedIn: 'production',
        },
      ],
    });
    expect(checkDefects(defects)).toContainEqual(
      expect.objectContaining({
        rule: 'DEF-008',
        finding: 'introduced in production after it was found in code',
      }),
    );
  });
});
