/**
 * Record → maintainable code (#107). Record with `npx playwright codegen <url> -o recording.ts`,
 * then convert: the recording becomes a screen definition (locators normalised by the locator
 * strategy), a generated ui object, a flow with one business method per action, and a test case
 * with steps, expected results and traceability tags. Deterministic; review the result as a PR.
 *
 *   npm run record -- convert --from recording.ts --client <c> --domain <d> --name "<journey>"
 *                     [--req ORD-12] [--tc TC-310] [--suite @regression] [--screen CheckoutPage]
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { nodeBin, packageArgs } from './lib/bin.mjs';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';

const [command, ...argv] = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const [from, client, domain, name] = [opt('from'), opt('client'), opt('domain'), opt('name')];
if (command !== 'convert' || !from || !client || !domain || !name) {
  console.error(
    'Usage: npm run record -- convert --from <recording.ts> --client <c> --domain <d> --name "<journey>"',
  );
  process.exit(1);
}
const outRoot = path.resolve(opt('out') ?? path.join(root, 'clients'));
const pascal = (s) =>
  s
    .split(/[^A-Za-z0-9]/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
const camel = (s) => pascal(s).replace(/^./, (c) => c.toLowerCase()) || 'element';
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const screenName = opt('screen') ?? `${pascal(domain)}Page`;
const str = (s) => s.replace(/\\'/g, "'");

// One locator call → a screen element definition (locator strategy order; CSS is flagged).
const LOCATORS = [
  [/getByTestId\('((?:[^'\\]|\\.)*)'\)/, (m) => ({ testId: str(m[1]) }), (d) => d.testId],
  [
    /getByRole\('(\w+)'(?:,\s*\{\s*name:\s*'((?:[^'\\]|\\.)*)'[^}]*\})?\)/,
    (m) => ({ role: m[1], ...(m[2] ? { name: str(m[2]) } : {}) }),
    (d) => d.name ?? d.role,
  ],
  [/getByLabel\('((?:[^'\\]|\\.)*)'\)/, (m) => ({ label: str(m[1]) }), (d) => d.label],
  [/getByPlaceholder\('((?:[^'\\]|\\.)*)'\)/, (m) => ({ placeholder: str(m[1]) }), (d) => d.placeholder],
  [/getByText\('((?:[^'\\]|\\.)*)'\)/, (m) => ({ text: str(m[1]) }), (d) => d.text],
];
const elements = {};
const flagged = [];
const elementFor = (expr) => {
  // Chained or CSS locators lose meaning as one element: flag them for a person (AUT-002, AUT-003).
  if ((expr.match(/getBy\w+\(/g) ?? []).length !== 1 || /\blocator\(/.test(expr)) {
    flagged.push(expr.trim());
    return undefined;
  }
  for (const [re, toDef, label] of LOCATORS) {
    const m = expr.match(re);
    if (!m) continue;
    const def = toDef(m);
    const existing = Object.entries(elements).find(([, d]) => JSON.stringify(d) === JSON.stringify(def));
    if (existing) return existing[0];
    let key = camel(label(def)).slice(0, 40);
    while (elements[key]) key += 'X';
    elements[key] = def;
    return key;
  }
  flagged.push(expr.trim());
  return undefined;
};

let screenPath = './';
const actions = [];
for (const raw of readFileSync(path.resolve(from), 'utf8').split('\n')) {
  const line = raw.trim();
  const goto = line.match(/^await page\.goto\('([^']+)'\)/);
  if (goto) {
    screenPath = goto[1].replace(/^https?:\/\/[^/]+/, '') || '/'; // origin-absolute: independent of the base URL's path
    continue;
  }
  const exp = line.match(
    /^await expect\(page\.(.+?)\)\.(toBeVisible|toHaveText|toContainText|toHaveValue|toBeChecked)\((.*)\);$/,
  );
  if (exp) {
    const key = elementFor(exp[1]);
    if (key) actions.push({ kind: 'expect', key, matcher: exp[2], arg: exp[3] });
    continue;
  }
  const act = line.match(/^await page\.(.+)\.(click|fill|press|check|uncheck|selectOption)\((.*)\);$/);
  if (act) {
    const key = elementFor(act[1]);
    if (key) actions.push({ kind: 'act', key, verb: act[2], arg: act[3] });
  }
}
if (!actions.length) {
  console.error('record: no recognisable actions in the recording');
  process.exit(1);
}
const firstAct = actions.find((a) => a.kind === 'act') ?? actions[0];
// Only the ready element is sure to exist when the screen opens; the rest appear as the journey runs.
const optional = new Set(Object.keys(elements));
optional.delete(firstAct.key);

// --out writes elsewhere (tests); otherwise into the client's workspace in either layout.
const base = opt('out')
  ? path.join(outRoot, client, 'domains', domain)
  : path.join(workspaceOf(client), 'domains', domain);
const screenFile = path.join(base, 'ui', `${slug(screenName.replace(/Page$/, ''))}.screen.json`);
const written = [];
const write = (file, text, once = false) => {
  if (once && existsSync(file)) return;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  written.push(path.relative(root, file));
};
write(
  screenFile,
  `${JSON.stringify(
    {
      name: screenName,
      path: screenPath,
      ready: firstAct.key,
      elements: Object.fromEntries(
        Object.entries(elements).map(([k, d]) => [
          k,
          { ...d, ...(optional.has(k) ? { optional: true } : {}) },
        ]),
      ),
    },
    null,
    2,
  )}\n`,
);

// Flow: one business method per recorded action, named by verb and element.
const methodOf = (a) => `${a.verb === 'selectOption' ? 'select' : a.verb}${pascal(a.key)}`;
const flowName = `${pascal(name)}Flow`;
const pageModule = `../ui/${path.basename(screenFile, '.screen.json')}.page`;
const methods = [
  ...new Map(actions.filter((a) => a.kind === 'act').map((a) => [methodOf(a), a])).values(),
].map((a) => {
  const takes = ['fill', 'press', 'selectOption'].includes(a.verb);
  return `  ${methodOf(a)}(${takes ? 'value: string' : ''}): Promise<void> {\n    return this.screen.${a.key}.${a.verb}(${takes ? 'value' : ''});\n  }`;
});
const getters = [...new Set(actions.filter((a) => a.kind === 'expect').map((a) => a.key))].map(
  (k) => `  get ${k}() {\n    return this.screen.${k};\n  }`,
);
const flowFile = path.join(base, 'flows', `${slug(name)}.flow.ts`);
write(
  flowFile,
  `import type { WebFixtures } from '@framework';
import { ${screenName} } from '${pageModule}';

/** ${name}: converted from a recording (#107); rename methods to business language as you review. */
export class ${flowName} {
  private constructor(private readonly screen: ${screenName}) {}

  static async open(openPage: WebFixtures['openPage']): Promise<${flowName}> {
    return new ${flowName}(await openPage(${screenName}));
  }

${[...methods, ...getters].join('\n\n')}
}
`,
);

// Test: steps with expected results, traceability tags.
const tags = [
  opt('suite') ?? '@regression',
  `@domain:${domain}`,
  ...(opt('req') ? [`@req:${opt('req')}`] : []),
  ...(opt('tc') ? [`@tc:${opt('tc')}`] : []),
];
const human = (k) => k.replace(/([A-Z])/g, ' $1').toLowerCase();
const stepOf = (a) => {
  if (a.kind === 'act') {
    const takes = ['fill', 'press', 'selectOption'].includes(a.verb);
    const title = `When they ${a.verb === 'selectOption' ? 'select' : a.verb} ${human(a.key)}${takes ? ` with ${a.arg}` : ''}`;
    return `    await step(${JSON.stringify(title)}, 'the action is accepted', () => flow.${methodOf(a)}(${takes ? a.arg : ''}));`;
  }
  const verb = {
    toBeVisible: 'is visible',
    toHaveText: 'shows',
    toContainText: 'contains',
    toHaveValue: 'has value',
    toBeChecked: 'is checked',
  }[a.matcher];
  const expected = `${human(a.key)} ${verb}${a.arg ? ` ${a.arg}` : ''}`;
  return `    await step(${JSON.stringify(`Then ${expected}`)}, ${JSON.stringify(expected)}, () => expect(flow.${a.key}).${a.matcher}(${a.arg}));`;
};
write(
  path.join(base, 'tests', 'web', `${slug(name)}.spec.ts`),
  `import { expect, step, test } from '@framework';
import { ${flowName} } from '../../flows/${slug(name)}.flow';

// Converted from a recording (#107): review step titles and expected results before merging.
test(${JSON.stringify(name)}, { tag: [${tags.map((t) => `'${t}'`).join(', ')}] }, async ({ openPage }) => {
  const flow = await step('Given the screen is open', 'it is ready for input', () => ${flowName}.open(openPage));
${actions.map(stepOf).join('\n')}
});
`,
);
// Wrapper (created once) and generated ui object.
write(
  screenFile.replace('.screen.json', '.page.ts'),
  `import { ${screenName}Base } from './${path.basename(screenFile, '.screen.json')}.generated';\n\nexport class ${screenName} extends ${screenName}Base {}\n`,
  true,
);
if (!opt('out'))
  spawnSync(nodeBin, [path.join(import.meta.dirname, 'ui.mjs'), 'gen', '--client', client], {
    cwd: root,
    stdio: 'ignore',
  });
spawnSync(
  nodeBin,
  packageArgs('prettier', 'prettier', [
    '--write',
    '--log-level',
    'warn',
    ...written.map((f) => path.join(root, f)),
  ]),
  {
    cwd: root,
    stdio: 'ignore',
  },
);
console.log(
  `record: ${actions.length} action(s), ${Object.keys(elements).length} element(s) → ${written.join(', ')}`,
);
if (flagged.length)
  console.log(
    `flagged (not user-facing locators, AUT-002 — replace by hand):\n${flagged.map((f) => `  - ${f}`).join('\n')}`,
  );
