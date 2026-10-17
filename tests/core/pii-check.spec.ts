import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// PII check (DAT-001, #610): personal data in a client framework's own test code is a finding;
// reserved test domains and reviewed lines (pii-allow) are not.
test('a client framework with personal data in its tests fails the check, naming each line', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-pii-'));
  try {
    const write = (file: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), text);
    };
    fs.writeFileSync(path.join(root, 'client.config.ts'), '');
    write(
      'domains/checkout/tests/web/pay.spec.ts',
      "const email = 'jane.doe@gmail.com';\nconst ok = 'qa@example.test';\n", // pii-allow: the fixture the check must find
    );
    write('shared/data/cards.ts', "export const card = '4111111111111111';\n"); // pii-allow: the fixture the check must find
    write('perf/orders.js', "const reviewed = '4111111111111111'; // pii-allow: published test card\n");
    const res = spawnSync(process.execPath, [path.join(PROJECT_ROOT, 'scripts/pii-check.mjs')], {
      encoding: 'utf8',
      env: { ...process.env, KEYSTONE_ROOT: root },
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('pii-check: 2 finding(s)');
    expect(res.stderr).toContain('domains/checkout/tests/web/pay.spec.ts:1');
    expect(res.stderr).toContain('shared/data/cards.ts:1');
    expect(res.stderr).not.toContain('example.test');
    expect(res.stderr).not.toContain('perf/orders.js');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
