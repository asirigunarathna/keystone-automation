/**
 * UI objects from screen definitions (#258), live scans and change impact (#110), healing fixes (#111).
 * Deterministic, no AI (ADR 0011).
 *
 *   npm run ui -- gen   --client <c>              *.screen.json → <screen>.generated.ts (always) + wrapper (once)
 *   npm run ui -- scan  --client <c> [--env e] [--update]
 *                                                  open each screen live; diff against clients/<c>/ui-baseline/;
 *                                                  --update records the baseline; report reports/ui-scan.md
 *   npm run ui -- conformance --client <c> [--env e]
 *                                                  page objects proven on every desktop and phone project (#617)
 *   npm run ui -- heal  [--apply]                  apply reports/heal-proposals.json to the definitions, regenerate
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { nodeBin, packageArgs } from './lib/bin.mjs';
import { conformanceFindings } from './lib/ui-conformance.mjs';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';

const [command, ...argv] = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);

const walk = (dir, match, out = []) => {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    const full = path.join(dir, e);
    if (statSync(full).isDirectory()) walk(full, match, out);
    else if (match(e)) out.push(full);
  }
  return out;
};
export const screenFiles = (client) => walk(workspaceOf(client), (f) => f.endsWith('.screen.json'));

const constName = (name) => `${name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()}_SCREEN`;
const describe = (d) =>
  d.testId
    ? `testId "${d.testId}"`
    : d.role
      ? `role ${d.role}${d.name ? ` "${d.name}"` : ''}`
      : d.label
        ? `label "${d.label}"`
        : d.placeholder
          ? `placeholder "${d.placeholder}"`
          : `text "${d.text}"`;

function generate(file) {
  const screen = JSON.parse(readFileSync(file, 'utf8'));
  const base = path.basename(file, '.screen.json');
  const dir = path.dirname(file);
  const rel = path.relative(root, file).split(path.sep).join('/');
  const C = constName(screen.name);
  const fields = Object.entries(screen.elements).map(([key, d]) => {
    const notes = [
      describe(d),
      d.many && 'many',
      d.optional && 'optional',
      d.fallbacks?.length && `${d.fallbacks.length} fallback(s)`,
    ]
      .filter(Boolean)
      .join(', ');
    return `  /** ${notes} */\n  get ${key}() {\n    return screenElement(this.page, ${C}, '${key}');\n  }`;
  });
  const code = `// Generated from ${base}.screen.json by Keystone (npm run ui -- gen); do not edit — edit the definition and regenerate.
import { BasePage, readyElement, screenElement, type ScreenDefinition } from '@framework';

export const ${C}: ScreenDefinition = ${JSON.stringify(screen, null, 2)};

/** Locators for ${screen.name}; business actions belong in the ${screen.name} wrapper. */
export abstract class ${screen.name}Base extends BasePage {
  static readonly screen = ${C};
  static readonly screenSource = '${rel}';
  protected readonly path = '${screen.path}';
${fields.join('\n')}
  protected get readyIndicator() {
    return readyElement(this.page, ${C});
  }
}
`;
  writeFileSync(path.join(dir, `${base}.generated.ts`), code);
  const wrapper = path.join(dir, `${base}.page.ts`);
  let created = false;
  if (!existsSync(wrapper)) {
    writeFileSync(
      wrapper,
      `import { ${screen.name}Base } from './${base}.generated';

/** Business actions for ${screen.name}; locators live in ${base}.screen.json (regenerate, never edit generated code). */
export class ${screen.name} extends ${screen.name}Base {}
`,
    );
    created = true;
  }
  return { file: rel, created };
}

function prettier(files) {
  if (files.length)
    spawnSync(nodeBin, packageArgs('prettier', 'prettier', ['--write', '--log-level', 'warn', ...files]), {
      cwd: root,
      stdio: 'inherit',
    });
}

if (command === 'gen') {
  const client = opt('client');
  if (!client) throw new Error('Usage: npm run ui -- gen --client <name>');
  const files = screenFiles(client);
  const results = files.map(generate);
  prettier(
    files.flatMap((f) => [f.replace('.screen.json', '.generated.ts'), f.replace('.screen.json', '.page.ts')]),
  );
  console.log(
    `ui gen: ${results.length} screen(s); ${results.filter((r) => r.created).length} new wrapper(s)`,
  );
} else if (command === 'scan') {
  const client = opt('client');
  if (!client) throw new Error('Usage: npm run ui -- scan --client <name> [--env <env>] [--update]');
  const env = {
    ...process.env,
    CLIENT: client,
    KEYSTONE_UI_SCAN: argv.includes('--update') ? 'update' : 'diff',
  };
  if (opt('env')) env.TEST_ENV = opt('env');
  rmSync(path.join(root, 'reports/ui-scan'), { recursive: true, force: true });
  const res = spawnSync(
    nodeBin,
    packageArgs('@playwright/test', 'playwright', ['test', '--project=ui-scan']),
    {
      cwd: root,
      env,
      stdio: 'ignore',
    },
  );
  // One report for people and agents: changes per screen with the code and tests they affect.
  const dir = path.join(root, 'reports/ui-scan');
  const results = existsSync(dir)
    ? readdirSync(dir).map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')))
    : [];
  const lines = [`# UI scan — ${client}`, ''];
  for (const r of results) {
    if (r.recorded) lines.push(`- **${r.screen}**: baseline recorded (${r.source})`);
    else if (!r.changes.length) lines.push(`- **${r.screen}**: no changes`);
    else {
      lines.push(
        `## ${r.screen} (${r.source})`,
        '',
        ...r.changes.map((c) => `- ${c.level === 'red' ? 'RED' : 'amber'}: ${c.what}`),
      );
      if (r.impact.code.length) lines.push('', `Affected code: ${r.impact.code.join(', ')}`);
      for (const t of r.impact.tests) lines.push(`- affected tests in ${t.file}: ${t.titles.join('; ')}`);
      lines.push('');
    }
  }
  if (!results.length)
    lines.push('No screens scanned: define screens (*.screen.json) and check the web base URL.');
  writeFileSync(path.join(root, 'reports/ui-scan.md'), `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
  process.exit(res.status ?? 1);
} else if (command === 'conformance') {
  // Page objects proven on every desktop and phone project before tests run (#617).
  const client = opt('client') ?? process.env.CLIENT;
  const env = { ...process.env, KEYSTONE_UI_CONFORMANCE: '1', ...(client ? { CLIENT: client } : {}) };
  if (opt('env')) env.TEST_ENV = opt('env');
  const dir = path.join(root, 'reports/ui-conformance');
  rmSync(dir, { recursive: true, force: true });
  spawnSync(nodeBin, packageArgs('@playwright/test', 'playwright', ['test', '--workers=2']), {
    cwd: root,
    env,
    stdio: 'ignore',
  });
  const records = walk(dir, (f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(f, 'utf8')));
  const findings = conformanceFindings(records);
  const errors = findings.filter((f) => f.severity === 'error');
  const md = [
    '# Page-object conformance',
    '',
    `${records.length} project(s) · ${records.reduce((n, r) => n + r.results.length, 0)} page-object checks · ${errors.length} error(s) · ${findings.length - errors.length} warning(s)`,
    '',
    ...findings.map((f) => `- **${f.severity}** ${f.kind} — ${f.pageObject}: ${f.message}`),
    '',
  ].join('\n');
  writeFileSync(path.join(root, 'reports/ui-conformance.md'), md);
  console.log(
    `ui conformance: ${records.length} projects, ${errors.length} error(s) → reports/ui-conformance.md`,
  );
  if (!records.length)
    console.log('ui conformance: no web or phone project ran (is the system under test up?)');
  process.exit(errors.length || !records.length ? 1 : 0);
} else if (command === 'heal') {
  const file = path.join(root, 'reports/heal-proposals.json');
  if (!existsSync(file)) {
    console.log('ui heal: no proposals (reports/heal-proposals.json)');
    process.exit(0);
  }
  const proposals = JSON.parse(readFileSync(file, 'utf8'));
  for (const p of proposals)
    console.log(`- ${p.screen}.${p.element}: ${describe(p.from)} → ${describe(p.to)} (${p.source})`);
  if (!argv.includes('--apply')) {
    console.log(
      'ui heal: dry run; add --apply to update the definitions and regenerate, then review and open a PR.',
    );
    process.exit(0);
  }
  const touched = new Set();
  for (const p of proposals) {
    const def = path.join(root, p.source);
    const screen = JSON.parse(readFileSync(def, 'utf8'));
    const el = screen.elements[p.element];
    // The working fallback becomes the primary; the broken primary is dropped, other fallbacks stay.
    const { many, optional, fallbacks = [] } = el;
    screen.elements[p.element] = {
      ...p.to,
      ...(many ? { many } : {}),
      ...(optional ? { optional } : {}),
      fallbacks: fallbacks.filter((f) => JSON.stringify(f) !== JSON.stringify(p.to)),
    };
    writeFileSync(def, `${JSON.stringify(screen, null, 2)}\n`);
    touched.add(def);
  }
  const regenerated = [...touched].map(generate);
  prettier([...touched, ...[...touched].map((f) => f.replace('.screen.json', '.generated.ts'))]);
  console.log(
    `ui heal: ${proposals.length} fix(es) applied to ${regenerated.length} definition(s); wrappers untouched.`,
  );
} else {
  console.error('Usage: npm run ui -- gen|scan|heal …');
  process.exit(1);
}
