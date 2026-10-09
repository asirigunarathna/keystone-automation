import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { loadRules, PROJECT_ROOT } from '../../src/core';

// Packs, catalogue and rules are IP: present in the Keystone repo, absent in client exports.
const dir = path.join(PROJECT_ROOT, 'packs');
test.skip(!fs.existsSync(dir), 'packs are not shipped in client exports');

test('every test pack points at a real capability, template and rule (#360)', () => {
  const caps = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'catalogue/capabilities.json'), 'utf8'))
    .capabilities as { key: string }[];
  const ruleIds = new Set(loadRules().map((r) => r.id));
  const packs = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  expect(packs.length).toBeGreaterThanOrEqual(10);
  for (const f of packs) {
    const pack = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    expect(pack.key, f).toBe(f.replace('.json', ''));
    expect(
      caps.map((c) => c.key),
      `${f} capability`,
    ).toContain(pack.capability);
    for (const r of pack.rules) expect(ruleIds.has(r), `${f} rule ${r}`).toBe(true);
    for (const sc of pack.scaffolds)
      expect(fs.existsSync(path.join(dir, 'templates', pack.key, sc.template)), `${f} ${sc.template}`).toBe(
        true,
      );
  }
});
