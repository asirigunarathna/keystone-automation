/**
 * Renders docs/kpis.md from catalogue/kpis.json and the rules that link to each KPI (#390), so
 * people read the same catalogue the tools validate.
 *   node scripts/kpis-doc.mjs            write docs/kpis.md
 *   node scripts/kpis-doc.mjs --check    fail when docs/kpis.md is out of date (part of verify)
 * Validation of the catalogue itself is the core loader's job (tests/core/kpis.spec.ts).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const file = path.join(root, 'catalogue/kpis.json');
const out = path.join(root, 'docs/kpis.md');
if (!existsSync(file)) process.exit(0); // client exports carry no catalogue

const FAMILIES = {
  product: 'Product quality',
  coverage: 'Coverage and progress',
  effectiveness: 'Test effectiveness',
  defects: 'Defect flow',
  automation: 'Automation health',
  delivery: 'Delivery performance (DORA)',
  operations: 'Operations and reliability',
  cost: 'Cost and effort',
};
const { kpis } = JSON.parse(readFileSync(file, 'utf8'));
const rulesDir = path.join(root, 'rules');
const rules = existsSync(rulesDir)
  ? readdirSync(rulesDir)
      .filter((f) => f.endsWith('.json'))
      .flatMap((f) => JSON.parse(readFileSync(path.join(rulesDir, f), 'utf8')).rules)
  : [];
const measuring = (id) => rules.filter((r) => r.measures?.includes(id)).map((r) => r.id);
const count = (s) => kpis.filter((k) => k.keystone.status === s).length;

const lines = [
  '# QA KPI catalogue',
  '',
  `Generated from \`catalogue/kpis.json\` by \`npm run rules:doc\`; edit the JSON, not this file. ${kpis.length} KPIs in ${new Set(kpis.map((k) => k.family)).size} families; Keystone computes ${count('built')}, ${count('reported')} need figures the engagement reports, ${count('planned')} planned on the card named.`,
  '',
  'Each KPI answers one question and measures at least one rule ([rule base](rules.md)). Engagements pick a balanced set (REP-009) in the profile plan, set targets and owners, and review them at every release. Targets are starting points to tune per client.',
  '',
  '`npm run kpis -- --client <name>` (`npx keystone kpis`) computes the built KPIs from run results, suite and `@monitor` run history, deployment events, defect records (`defects.json`, [defect records](defects.md)), the profile plan and git, plus imported lcov (`--lcov --base`) and Stryker (`--mutation`) reports, and writes `reports/kpis.md` beside each target. Pipelines record deployments for the DORA keys with `npm run deploy -- --client <c> --env production --status success|failed|restored [--kind fix]` (`npx keystone deploy`).',
];
for (const [family, name] of Object.entries(FAMILIES)) {
  const list = kpis.filter((k) => k.family === family);
  if (!list.length) continue;
  lines.push('', `## ${name}`, '');
  for (const k of list) {
    lines.push(
      `### ${k.id}`,
      '',
      `**${k.name}** — ${k.question}`,
      '',
      `- **Formula:** ${k.formula}`,
      `- **Better:** ${k.better}${k.target ? ` · **Starting target:** ${k.target}` : ''}`,
      `- **Data:** ${k.source} · **Keystone:** ${k.keystone.status} — ${k.keystone.ref}`,
      `- **Measures rules:** ${measuring(k.id).join(', ') || '—'}`,
      ...(k.phase
        ? [
            `- **SDLC phase:** ${k.phase}${k.layer ? ` · **Layer:** ${k.layer}` : ''}${k.shift ? ` · **Shift:** ${k.shift}` : ''}`,
          ]
        : []),
      ...(k.signal ? [`- **Bottleneck signal:** ${k.signal}`] : []),
      ...(k.causes?.length ? [`- **Usual root causes:** ${k.causes.join('; ')}`] : []),
      ...(k.matrix
        ? [`- **Owner's matrix:** ${k.matrix.metric} — target ${k.matrix.target}; ${k.matrix.formula}`]
        : []),
      `- **Sources:** ${k.sources.join('; ')}`,
      '',
    );
  }
}
const text = `${lines
  .join('\n')
  .replace(/\n{3,}/g, '\n\n')
  .trimEnd()}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(out) || readFileSync(out, 'utf8') !== text) {
    console.error('docs/kpis.md is out of date: run npm run rules:doc');
    process.exit(1);
  }
} else {
  writeFileSync(out, text);
  console.log(`docs/kpis.md: ${kpis.length} KPIs`);
}
