/**
 * Test-id gap report (#269): ranks every locator in clients' ui objects and lists the ones front-end
 * teams should back with a test id. Static and deterministic; no browser needed.
 *
 *   npm run locators:report [-- --client <name>]   → reports/locator-gaps.md
 *
 * STABLE   role, label, alt text, test id — survive markup changes (AUT-002)
 * FRAGILE  text, placeholder, title, #id, [name] — break on copy or refactor; request a test id
 * GAP      any other CSS — structural; replace with role/label or a test id
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { clientDir as workspaceOf, projectRoot as root, singleClient } from './lib/project.mjs';

const only = process.argv.includes('--client')
  ? process.argv[process.argv.indexOf('--client') + 1]
  : undefined;
const CALL =
  /\.(getByRole|getByLabel|getByAltText|getByTestId|getByText|getByPlaceholder|getByTitle|locator)\(\s*(['"`])([^'"`]*)\2/g;

function classify(method, arg) {
  if (['getByRole', 'getByLabel', 'getByAltText', 'getByTestId'].includes(method)) return 'STABLE';
  if (['getByText', 'getByPlaceholder', 'getByTitle'].includes(method)) return 'FRAGILE';
  if (/^#[\w-]+$/.test(arg) || /^\[(name|aria-label|data-[\w-]+)=/.test(arg)) return 'FRAGILE';
  return 'GAP';
}

function* uiFiles(dir) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) yield* uiFiles(full);
    else if (entry.endsWith('.ts') && full.split(path.sep).includes('ui')) yield full;
  }
}

const clients = singleClient
  ? ['']
  : readdirSync(path.join(root, 'clients')).filter((c) => !c.startsWith('_') && (!only || c === only));
const rows = [];
for (const client of clients) {
  for (const file of uiFiles(workspaceOf(client))) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        for (const m of line.matchAll(CALL)) {
          rows.push({
            client,
            file: path.relative(root, file),
            line: i + 1,
            method: m[1],
            arg: m[3],
            status: classify(m[1], m[3]),
          });
        }
      });
  }
}

const count = (s) => rows.filter((r) => r.status === s).length;
const lines = [
  '# Locator gaps',
  '',
  `${rows.length} locators in ui objects — STABLE ${count('STABLE')}, FRAGILE ${count('FRAGILE')}, GAP ${count('GAP')}.`,
  '',
  'Ask front-end teams for a test id (or an accessible name) on every FRAGILE and GAP element below.',
  '',
  '| Status | Client | Location | Locator |',
  '| --- | --- | --- | --- |',
  ...rows
    .filter((r) => r.status !== 'STABLE')
    .sort((a, b) => (a.status < b.status ? -1 : 1))
    .map((r) => `| ${r.status} | ${r.client} | ${r.file}:${r.line} | \`${r.method}('${r.arg}')\` |`),
];
const out = path.join(root, 'reports/locator-gaps.md');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `${lines.join('\n')}\n`);
console.log(
  `locators: ${rows.length} (STABLE ${count('STABLE')}, FRAGILE ${count('FRAGILE')}, GAP ${count('GAP')}) → reports/locator-gaps.md`,
);
if (!existsSync(out)) process.exit(1);
