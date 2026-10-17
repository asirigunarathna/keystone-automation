import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { FrameworkError, loadRules, PROJECT_ROOT, RULE_AREAS, RULES_DIR, rulesFor } from '../../src/core';

// Rule sources stay in Keystone; the licensed runtime carries the versioned rule data.
test.skip(!fs.existsSync(RULES_DIR), 'rule base not present (client export)');

test.describe('QA/QE rule base (#294)', () => {
  test('every area has rules, ids are unique and well-formed', () => {
    const rules = loadRules();
    expect(new Set(rules.map((r) => r.area))).toEqual(new Set(Object.keys(RULE_AREAS)));
    expect(new Set(rules.map((r) => r.id)).size).toBe(rules.length);
    expect(rules.length).toBeGreaterThanOrEqual(141);
    expect(rules.filter((r) => r.level === 'must').length).toBeGreaterThan(rules.length / 2);
  });

  test('manual-only must rules do not grow (#380)', () => {
    const automated = new Set(['lint', 'gate', 'check', 'scaffold']);
    const manual = loadRules().filter(
      (r) => r.level === 'must' && !r.enforcement.some((e) => automated.has(e.kind)),
    );
    // Ratchet: lower this as rules gain automated enforcement; never raise it.
    expect(manual.length).toBeLessThanOrEqual(9);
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

  test('every rule names its source: a book, a standard or the Keystone decision that set it (#611)', () => {
    const unsourced = loadRules()
      .filter((r) => !r.sources.length)
      .map((r) => r.id);
    expect(unsourced).toEqual([]);
  });

  test('licensed runtime seals the rule base and catalogue and loads them without client-local files', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-runtime-rules-'));
    try {
      for (const name of ['src', 'scripts', 'templates', 'catalogue', 'rules', 'licence'])
        fs.cpSync(path.join(PROJECT_ROOT, name), path.join(temp, name), { recursive: true });
      for (const name of ['package.json', 'tsconfig.json', 'tsconfig.build.json'])
        fs.copyFileSync(path.join(PROJECT_ROOT, name), path.join(temp, name));
      fs.symlinkSync(
        path.join(PROJECT_ROOT, 'node_modules'),
        path.join(temp, 'node_modules'),
        process.platform === 'win32' ? 'junction' : 'dir',
      );

      const build = spawnSync(process.execPath, ['scripts/build-runtime.mjs'], {
        cwd: temp,
        encoding: 'utf8',
      });
      expect(build.status, build.stderr).toBe(0);

      const runtime = path.join(temp, 'dist/runtime');
      const packed = spawnSync('npm', ['pack', '--dry-run', '--json'], {
        cwd: runtime,
        encoding: 'utf8',
      });
      expect(packed.status, packed.stderr).toBe(0);
      const packResults: { files: { path: string }[] }[] = JSON.parse(packed.stdout);
      const files = new Set(packResults[0]!.files.map((file) => file.path));
      // Sealed IP (ADR 0022): no readable rule or catalogue file ships.
      expect(files.has('ip.sealed')).toBe(true);
      expect(
        [...files].some((file) => file.startsWith('rules/') || /^cli\/data\/[^/]+\.json$/.test(file)),
      ).toBe(false);
      expect(files.has('scripts/generate-client.mjs')).toBe(false);
      expect([...files].some((file) => file.startsWith('skills/') || file.startsWith('packs/'))).toBe(false);

      const client = path.join(temp, 'client');
      const packageDir = path.join(client, 'node_modules/@asirigunarathna/keystone-runtime');
      fs.mkdirSync(path.dirname(packageDir), { recursive: true });
      fs.cpSync(runtime, packageDir, { recursive: true });
      const smoke = [
        "const assert = require('node:assert/strict');",
        "const fs = require('node:fs');",
        `const packageDir = ${JSON.stringify(packageDir)};`,
        "const rules = require(packageDir + '/core/rules.js');",
        "const kpis = require(packageDir + '/core/kpis.js');",
        "assert.equal(fs.readFileSync(packageDir + '/ip.sealed').includes('LAY-003'), false);",
        `assert.equal(rules.loadRules().length, ${loadRules().length});`,
        'assert.ok(kpis.loadKpis().length > 30);',
        "assert.equal(fs.existsSync('rules'), false);",
      ].join('\n');
      const load = spawnSync(process.execPath, ['-e', smoke], {
        cwd: client,
        encoding: 'utf8',
        env: { ...process.env, NODE_PATH: path.join(PROJECT_ROOT, 'node_modules') },
      });
      expect(load.status, load.stderr).toBe(0);
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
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
