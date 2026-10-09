import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { FrameworkError, loadRules, RULE_AREAS, RULES_DIR, rulesFor } from '../../src/core';

// The rule base is IP: it stays in the Keystone repo and is not shipped in client exports.
test.skip(!fs.existsSync(RULES_DIR), 'rule base not present (client export)');

test.describe('QA/QE rule base (#294)', () => {
  test('every area has rules, ids are unique and well-formed', () => {
    const rules = loadRules();
    expect(new Set(rules.map((r) => r.area))).toEqual(new Set(Object.keys(RULE_AREAS)));
    expect(new Set(rules.map((r) => r.id)).size).toBe(rules.length);
    expect(rules.length).toBeGreaterThanOrEqual(125);
    expect(rules.filter((r) => r.level === 'must').length).toBeGreaterThan(rules.length / 2);
  });

  test('manual-only must rules do not grow (#380)', () => {
    const automated = new Set(['lint', 'gate', 'check', 'scaffold']);
    const manual = loadRules().filter(
      (r) => r.level === 'must' && !r.enforcement.some((e) => automated.has(e.kind)),
    );
    // Ratchet: lower this as rules gain automated enforcement; never raise it.
    expect(manual.length).toBeLessThanOrEqual(18);
  });

  test('conditional rules apply only to matching profiles', () => {
    const rules = loadRules();
    const minimal = rulesFor(rules, []).map((r) => r.id);
    const full = rulesFor(rules, ['ui', 'api', 'openapi', 'ai-enabled', 'regulated']).map((r) => r.id);
    expect(minimal).toContain('AIG-001'); // deterministic by default always applies
    expect(minimal).not.toContain('AIG-002'); // AI opt-in rules only when AI is enabled
    expect(full).toContain('AIG-002');
    expect(full).toContain('LAY-003'); // contracts from the spec need an OpenAPI spec
    expect(minimal).not.toContain('LAY-003');
    expect(full.length).toBeGreaterThan(minimal.length);
  });

  test('rejects malformed rule files', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-'));
    fs.writeFileSync(path.join(dir, 'aut.json'), JSON.stringify({ area: 'AUT', rules: [{ id: 'XYZ-001' }] }));
    try {
      loadRules(dir);
      throw new Error('expected RULES_INVALID');
    } catch (e) {
      expect((e as FrameworkError).code).toBe('RULES_INVALID');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
