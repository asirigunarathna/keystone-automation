/**
 * Renders docs/rules.md from rules/*.json, so people read exactly what the tools enforce.
 *   npm run rules:doc            write docs/rules.md
 *   npm run rules:doc -- --check fail when docs/rules.md is out of date (part of verify)
 * Validation of the rules themselves is the core loader's job (tests/core/rules.spec.ts).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'rules');
const out = path.join(root, 'docs/rules.md');
if (!existsSync(dir)) process.exit(0); // client exports carry no rule base

const ORDER = [
  'STR',
  'REQ',
  'DES',
  'LAY',
  'FUN',
  'NFR',
  'DAT',
  'AUT',
  'TQA',
  'EXE',
  'DEF',
  'REP',
  'DEL',
  'SUS',
  'SEC',
  'AIG',
];
const NAMES = {
  STR: 'Strategy and governance',
  REQ: 'Requirements and testability',
  DES: 'Test design',
  LAY: 'Test levels and layers',
  FUN: 'Functional testing',
  NFR: 'Non-functional testing',
  DAT: 'Test data and environments',
  AUT: 'Automation engineering',
  TQA: 'Test code quality',
  EXE: 'Execution and CI/CD',
  DEF: 'Defects and triage',
  REP: 'Reporting and metrics',
  DEL: 'Delivery and engagement',
  SUS: 'Sustainability',
  SEC: 'Security and privacy of testing',
  AIG: 'AI governance',
};
const files = Object.fromEntries(
  readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const d = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
      return [d.area, d.rules];
    }),
);
const when = (w) =>
  !w
    ? 'always'
    : [w.all && `all of ${w.all.join(', ')}`, w.any && `any of ${w.any.join(', ')}`]
        .filter(Boolean)
        .join('; ');
const all = Object.values(files).flat();
// Automated enforcement runs in Keystone; doc and review rely on people (#380).
const AUTOMATED = new Set(['lint', 'gate', 'check', 'scaffold']);
const manual = all.filter((r) => !r.enforcement.some((e) => AUTOMATED.has(e.kind)));
const lines = [
  '# QA/QE rule base',
  '',
  `Generated from \`rules/*.json\` by \`npm run rules:doc\`; edit the JSON, not this file. ${all.length} rules in ${Object.keys(files).length} areas — must ${all.filter((r) => r.level === 'must').length}, should ${all.filter((r) => r.level === 'should').length}, may ${all.filter((r) => r.level === 'may').length}.`,
  '',
  'Each rule states when it applies (profile facts) and how Keystone enforces it. The licensed runtime carries the rule data sealed (ADR 0022); each client strategy lists only applicable rule IDs and why each applies.',
  '',
  `**Automated:** ${all.length - manual.length} of ${all.length} rules are enforced by lint, gate, check or scaffold; ${manual.length} still rely on doc or review only (listed under [Automation backlog](#automation-backlog)).`,
];
for (const area of ORDER.filter((a) => files[a])) {
  lines.push('', `## ${area} · ${NAMES[area]}`, '');
  for (const r of files[area]) {
    lines.push(
      `### ${r.id} — ${r.title} (${r.level})`,
      '',
      r.statement,
      '',
      `- **Why:** ${r.rationale}`,
      `- **Applies:** ${when(r.appliesWhen)}`,
    );
    lines.push(`- **Enforced by:** ${r.enforcement.map((e) => `${e.kind} — ${e.ref}`).join('; ')}`);
    if (r.measures?.length)
      lines.push(`- **Measured by:** ${r.measures.map((k) => `[${k}](kpis.md#${k})`).join(', ')}`);
    if (r.sources?.length) lines.push(`- **Sources:** ${r.sources.join('; ')}`);
    lines.push('');
  }
}
lines.push(
  '',
  '## Automation backlog',
  '',
  'Rules enforced only by doc or review. Each needs a deterministic check; `must` rules first.',
  '',
  ...manual
    .sort((a, b) => (a.level === b.level ? a.id.localeCompare(b.id) : a.level === 'must' ? -1 : 1))
    .map((r) => `- ${r.id} — ${r.title} (${r.level})`),
);
const text = `${lines
  .join('\n')
  .replace(/\n{3,}/g, '\n\n')
  .trimEnd()}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(out) || readFileSync(out, 'utf8') !== text) {
    console.error('docs/rules.md is out of date: run npm run rules:doc');
    process.exit(1);
  }
} else {
  writeFileSync(out, text);
  console.log(`docs/rules.md: ${all.length} rules`);
}
