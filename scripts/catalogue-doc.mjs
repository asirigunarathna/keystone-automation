/**
 * Capability catalogue for client conversations (#63), generated from code: the capability
 * catalogue plus each module's and adapter's own descriptor. `--check` fails when it is stale.
 *
 *   node scripts/catalogue-doc.mjs [--check]   → docs/catalogue.md and the tool landscape in
 *                                               docs/product/capabilities.md (catalogue/landscape.json)
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'docs/catalogue.md');
const field = (src, name) => src.match(new RegExp(`${name}:\\s*\\n?\\s*'([^']*)'`))?.[1] ?? '';
const describe = (file) => {
  const src = readFileSync(file, 'utf8');
  return {
    // A descriptor may name itself through a NAME constant shared with its messages.
    name: field(src, 'name') || (src.match(/const NAME = '([^']*)'/)?.[1] ?? ''),
    version: field(src, 'version'),
    status: field(src, 'status'),
    kind: field(src, 'kind'),
    description: field(src, 'description'),
  };
};

const modules = readdirSync(path.join(root, 'src/modules'))
  .map((m) => path.join(root, 'src/modules', m, 'module.ts'))
  .filter(existsSync)
  .map(describe);
const adapterFiles = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (
      e.name === 'index.ts' &&
      dir !== path.join(root, 'src/adapters') &&
      readFileSync(full, 'utf8').includes('defineAdapter(')
    )
      adapterFiles.push(full);
  }
};
walk(path.join(root, 'src/adapters'));
const adapters = adapterFiles.map((f) => ({
  ...describe(f),
  dir: path.relative(path.join(root, 'src/adapters'), path.dirname(f)),
}));
const caps = JSON.parse(readFileSync(path.join(root, 'catalogue/capabilities.json'), 'utf8')).capabilities;

const lines = [
  '# Capability catalogue',
  '',
  'Generated from code by `node scripts/catalogue-doc.mjs` (checked in `npm run verify`); do not edit by hand. Use it to scope an engagement: what a client gets today, with which tool, and what is planned.',
  '',
  '## Capabilities',
  '',
  '| Capability | Level | Default tool | Alternatives | Status |',
  '| --- | --- | --- | --- | --- |',
  ...caps.map(
    (c) =>
      `| ${c.name} | ${c.level} | ${c.defaultTool} | ${c.alternatives.map((a) => `${a.tool} (${a.when})`).join('; ') || '—'} | ${c.status === 'built' ? `built (\`${c.module}\`)` : `planned ${c.card ?? ''}`} |`,
  ),
  '',
  '## Modules',
  '',
  '| Module | Version | Status | What the client gets |',
  '| --- | --- | --- | --- |',
  ...modules
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((m) => `| \`${m.name}\` | ${m.version} | ${m.status} | ${m.description} |`),
  '',
  '## Adapters',
  '',
  '| Adapter | Kind | Select in keystone.json | Status | What it does |',
  '| --- | --- | --- | --- | --- |',
  ...adapters
    .sort((a, b) => a.dir.localeCompare(b.dir))
    .map((a) => `| \`${a.name}\` | ${a.kind} | \`${a.dir}\` | ${a.status} | ${a.description} |`),
  '',
];
const text = `${lines.join('\n')}`;

// The tool landscape (ADR 0019, #497): every recognised tool per QA/QE branch, from one file.
const landscape = JSON.parse(readFileSync(path.join(root, 'catalogue/landscape.json'), 'utf8'));
const today = (b) => {
  const at = (level) => b.tools.filter((t) => t.level === level).map((t) => t.name);
  const built = b.tools.filter((t) => t.status === 'built' && !t.level).map((t) => t.name);
  const partial = b.tools.filter((t) => t.status === 'partial').map((t) => t.name);
  // Keystone's own part of a branch counts as built unless marked partial (keystoneStatus).
  if (b.keystone && b.keystoneStatus === 'partial') partial.push(b.keystone);
  const parts = [
    ...at('P3').map((n) => `${n} P3`),
    ...(at('P1').length ? [`${at('P1').join(', ')} P1`] : []),
    ...built,
    ...(b.keystone && b.keystoneStatus !== 'partial' ? [b.keystone] : []),
  ];
  if (parts.length) return `✓ ${parts.join(' · ')}${partial.length ? ` · ◐ ${partial.join(', ')}` : ''}`;
  return partial.length ? `◐ ${partial.join(', ')}` : '○';
};
const names = (b, free) =>
  b.tools
    .filter((t) => (t.licence === 'commercial') !== free)
    .map((t) => t.name)
    .join(', ') || '—';
const landscapeText = [
  '<!-- landscape:start (generated from catalogue/landscape.json by node scripts/catalogue-doc.mjs) -->',
  '',
  ...landscape.groups.flatMap((g) => [
    `### ${g.name}`,
    '',
    ...(g.intro ? [g.intro, ''] : []),
    '| Branch | Open source and free | Commercial | Today | Cards |',
    '| --- | --- | --- | --- | --- |',
    ...landscape.branches
      .filter((b) => b.group === g.key)
      .map(
        (b) =>
          `| ${b.name} | ${names(b, true)} | ${names(b, false)} | ${today(b)} | ${b.cards.join(', ') || '—'} |`,
      ),
    '',
  ]),
  '<!-- landscape:end -->',
].join('\n');
const capsDoc = path.join(root, 'docs/product/capabilities.md');
const capsText = readFileSync(capsDoc, 'utf8');
const start = capsText.indexOf('<!-- landscape:start');
const end = capsText.indexOf('<!-- landscape:end -->') + '<!-- landscape:end -->'.length;
if (start < 0 || end < start) throw new Error('docs/product/capabilities.md has no landscape markers');
const capsNext = `${capsText.slice(0, start)}${landscapeText}${capsText.slice(end)}`;

if (process.argv.includes('--check')) {
  // Prettier pads tables; compare content, not padding.
  const norm = (t) => t.replace(/-{3,}/g, '---').replace(/\s+/g, ' ');
  const current = existsSync(out) ? readFileSync(out, 'utf8') : '';
  if (norm(current) !== norm(text)) {
    console.error('docs/catalogue.md is stale: run node scripts/catalogue-doc.mjs');
    process.exit(1);
  }
  if (norm(capsText) !== norm(capsNext)) {
    console.error(
      'the tool landscape in docs/product/capabilities.md is stale: run node scripts/catalogue-doc.mjs',
    );
    process.exit(1);
  }
} else {
  writeFileSync(out, text);
  writeFileSync(capsDoc, capsNext);
  console.log(
    `catalogue: ${caps.length} capabilities, ${modules.length} modules, ${adapters.length} adapters → docs/catalogue.md; landscape: ${landscape.branches.length} branches, ${landscape.branches.reduce((n, b) => n + b.tools.length, 0)} tools`,
  );
}
