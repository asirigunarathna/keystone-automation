/**
 * Tester platform (#362, ADR 0015): grow and finish a client's test packs.
 *
 *   npm run ks -- pack add <pack> --client <c> --reason "<why>" --owner "<who>"
 *   npm run ks -- case new --client <c> --domain <d> --pack <pack> --name "<case>"
 *   npm run ks -- matrix --client <c>        → reports/completion.md
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';
import { nodeBin } from './lib/bin.mjs';

const [command, sub, ...rest] = process.argv.slice(2);
const argv = [sub, ...rest];
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const client = opt('client');
const clientDir = workspaceOf(client ?? '');
const die = (msg) => {
  console.error(msg);
  process.exit(1);
};
if (!client || !existsSync(clientDir)) die(`Unknown client "${client}" (clients/<c>)`);
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const pack = (key) => {
  const file = path.join(root, 'packs', `${key}.json`);
  if (!existsSync(file)) die(`Unknown pack "${key}" (packs/*.json)`);
  return JSON.parse(readFileSync(file, 'utf8'));
};

if (command === 'pack' && sub === 'add') {
  const key = rest[0];
  pack(key);
  const [reason, owner] = [opt('reason'), opt('owner')];
  if (!reason || reason.length < 10 || !owner) die('pack add needs --reason (10+ characters) and --owner');
  const file = path.join(clientDir, 'keystone.rules.json');
  const rules = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  rules.packs = [...(rules.packs ?? []).filter((o) => o.key !== key), { key, action: 'add', reason, owner }];
  writeFileSync(file, `${JSON.stringify(rules, null, 2)}\n`);
  // Regenerate: new scaffolds are added, nothing a tester wrote is overwritten.
  const res = spawnSync(
    nodeBin,
    [
      path.join(import.meta.dirname, 'generate-client.mjs'),
      '--profile',
      path.join(clientDir, 'profile.json'),
    ],
    { cwd: root, encoding: 'utf8' },
  );
  if (res.status !== 0) die(res.stderr);
  // keystone.json is client-owned once written: merge the pack's module instead of overwriting it.
  const caps = JSON.parse(readFileSync(path.join(root, 'catalogue/capabilities.json'), 'utf8')).capabilities;
  const module = caps.find((c) => c.key === pack(key).capability)?.module;
  const ksFile = path.join(clientDir, 'keystone.json');
  if (module && existsSync(ksFile)) {
    const ks = JSON.parse(readFileSync(ksFile, 'utf8'));
    if (!ks.modules.includes(module)) {
      ks.modules = [...ks.modules, module].sort((a, b) => a.localeCompare(b, 'en'));
      writeFileSync(ksFile, `${JSON.stringify(ks, null, 2)}\n`);
    }
  }
  console.log(`pack ${key} added to ${client}; regenerated (tester files and client config untouched)`);
} else if (command === 'case' && sub === 'new') {
  const [domain, name, p] = [opt('domain'), opt('name'), pack(opt('pack') ?? 'web-journeys')];
  if (!domain || !name) die('case new needs --domain, --pack and --name');
  const sc = p.scaffolds.find((x) => x.template.endsWith('.ts'));
  if (!sc) die(`Pack ${p.key} has no case template`);
  const vars = {
    domain,
    Domain: domain.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase()),
    journey: name,
    slug: slug(name),
    system: opt('system') ?? '<system>',
    tags: "'@regression'",
  };
  const fill = (t) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? `{{${k}}}`);
  const dir = path.dirname(fill(sc.path));
  const file = path.join(clientDir, dir, `${slug(name)}.scaffold.ts`);
  if (existsSync(file)) die(`${path.relative(root, file)} exists`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, fill(readFileSync(path.join(root, 'packs/templates', p.key, sc.template), 'utf8')));
  console.log(`case scaffold: ${path.relative(root, file)} (${p.name}: ${p.levels.join(', ')})`);
} else if (command === 'matrix') {
  // Completion matrix: finished cases (.spec.ts) vs open scaffolds (.scaffold.ts) per domain and level.
  const LEVEL = [
    [/tests\/api\/.*-layers\./, 'API L0–L2'],
    [/tests\/api\/.*-workflows\./, 'API L4'],
    [/tests\/api\//, 'API L3'],
    [/tests\/web\//, 'Web journeys'],
    [/tests\/perf\//, 'Performance'],
    [/tests\/security\//, 'Security'],
  ];
  const files = [];
  const walk = (d) => {
    for (const e of readdirSync(d)) {
      const f = path.join(d, e);
      if (statSync(f).isDirectory()) walk(f);
      else if (/\.(spec|scaffold)\.ts$/.test(e)) files.push(f);
    }
  };
  const domainsDir = path.join(clientDir, 'domains');
  if (existsSync(domainsDir)) walk(domainsDir);
  const cells = {};
  for (const f of files) {
    const rel = path.relative(domainsDir, f).split(path.sep).join('/');
    const domain = rel.split('/')[0];
    const text = readFileSync(f, 'utf8');
    const level = /defineApiLayers\(/.test(text)
      ? 'API L0–L2'
      : /defineApiWorkflows\(/.test(text)
        ? 'API L4'
        : (LEVEL.find(([re]) => re.test(rel))?.[1] ?? 'Other');
    const c = ((cells[domain] ??= {})[level] ??= { done: 0, open: 0 });
    if (f.endsWith('.scaffold.ts')) c.open++;
    else c.done++;
  }
  const levels = [...LEVEL.map(([, l]) => l), 'Other'].filter((l) => Object.values(cells).some((d) => d[l]));
  const totals = Object.values(cells).flatMap((d) => Object.values(d));
  const done = totals.reduce((a, c) => a + c.done, 0);
  const all = totals.reduce((a, c) => a + c.done + c.open, 0);
  const lines = [
    `# Test pack completion — ${client}`,
    '',
    `${done} of ${all} cases finished (${all ? Math.round((done / all) * 100) : 0}%); a cell shows finished / total, open scaffolds still to complete.`,
    '',
    `| Domain | ${levels.join(' | ')} |`,
    `| --- | ${levels.map(() => '---').join(' | ')} |`,
    ...Object.keys(cells)
      .sort((a, b) => a.localeCompare(b, 'en'))
      .map(
        (d) =>
          `| ${d} | ${levels.map((l) => (cells[d][l] ? `${cells[d][l].done} / ${cells[d][l].done + cells[d][l].open}` : '—')).join(' | ')} |`,
      ),
  ];
  mkdirSync(path.join(root, 'reports'), { recursive: true });
  writeFileSync(path.join(root, 'reports/completion.md'), `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
} else die('Usage: npm run ks -- pack add | case new | matrix  (see scripts/platform.mjs)');
