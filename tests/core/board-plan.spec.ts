import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// The board CLI is IP tooling: present in the Keystone repo, absent in client exports.
const lib = path.join(PROJECT_ROOT, 'scripts/lib/board.mjs');
test.skip(!fs.existsSync(lib), 'board CLI is not shipped in client exports');

/** Runs an expression against scripts/lib/board.mjs in Node (ESM) and returns its JSON result. */
function board<T>(expression: string): T {
  const code = `import * as b from '${pathToFileURL(lib).href}'; console.log(JSON.stringify(${expression}));`;
  const out = spawnSync('node', ['--input-type=module', '-e', code], { encoding: 'utf8' });
  if (out.status !== 0) throw new Error(out.stderr);
  return JSON.parse(out.stdout) as T;
}

test('a new card gets its delivery row once, before "Done when" (#205)', () => {
  const row = board<string>(
    `b.deliveryRow(401, { title: 'Slack notifier for run summaries', labels: ['type:feature', 'area:adapter'], milestone: 'M5 · Client ecosystem (0.7.0)' })`,
  );
  expect(row).toBe('| #401 | `feat/401-slack-notifier-for-run-summaries` | dev (squash) | 0.7.0 | |');
  expect(
    board<string>(`b.deliveryRow(402, { title: 'Glossary', labels: ['type:docs'], milestone: 'Backlog' })`),
  ).toContain('`docs/402-glossary` | dev (squash) | unscheduled');

  const body =
    '**Summary:** Deliver WS9.\n\n| Card | Branch | Into | Release | PR |\n| --- | --- | --- | --- | --- |\n\n**Done when:** all merged.';
  const [once, twice] = board<[string, string]>(
    `(() => { const r = ${JSON.stringify(row)}; const o = b.withDeliveryRow(${JSON.stringify(body)}, 401, r); return [o, b.withDeliveryRow(o, 401, r)]; })()`,
  );
  expect(once).toContain(`${row}\n\n**Done when:**`);
  expect(twice).toBe(once);
});
