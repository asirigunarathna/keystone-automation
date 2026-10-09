import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { FrameworkError, KPI_FAMILIES, KPIS_FILE, loadKpis, loadRules } from '../../src/core';

// The KPI catalogue is IP like the rule base: present in the Keystone repo, absent in client exports.
test.skip(!fs.existsSync(KPIS_FILE), 'KPI catalogue not present (client export)');

test.describe('QA KPI catalogue (#390)', () => {
  test('covers every family and measures at least one rule each', () => {
    const kpis = loadKpis();
    const rules = loadRules();
    expect(new Set(kpis.map((k) => k.family))).toEqual(new Set(Object.keys(KPI_FAMILIES)));
    // REP-007: a metric that informs no rule is vanity reporting.
    for (const k of kpis)
      expect(
        rules.some((r) => r.measures.includes(k.id)),
        k.id,
      ).toBe(true);
  });

  test('rules link only to catalogued KPIs', () => {
    const ids = new Set(loadKpis().map((k) => k.id));
    for (const r of loadRules()) for (const m of r.measures) expect(ids.has(m), `${r.id} → ${m}`).toBe(true);
  });

  test('rejects duplicate ids', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpis-'));
    const file = path.join(dir, 'kpis.json');
    const kpi = {
      id: 'pass-rate',
      family: 'automation',
      name: 'Pass rate',
      question: 'Is the suite stable?',
      formula: 'passed / executed',
      better: 'higher',
      source: 'run-history',
      keystone: { status: 'built', ref: 'npm run trends' },
      sources: ['x'],
    };
    fs.writeFileSync(file, JSON.stringify({ kpis: [kpi, kpi] }));
    try {
      loadKpis(file);
      throw new Error('expected KPIS_INVALID');
    } catch (e) {
      expect((e as FrameworkError).code).toBe('KPIS_INVALID');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
