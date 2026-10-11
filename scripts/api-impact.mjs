/**
 * Contract-change impact and stale-operation preflight (#75, #268). Deterministic, no AI.
 *
 *   npm run api:impact -- --old <spec> --new <spec> [--client <name>] [--fail-on-breaking]
 *       diff two OpenAPI versions (files or URLs): operations added, removed or changed, classified
 *       breaking or additive, and the client tests that declare each changed @op:<operationId>.
 *   npm run api:preflight -- --spec <spec> --client <name>
 *       every @op:<operationId> used by the client's tests must exist in the spec; fails fast before
 *       a run when the spec renamed or removed one.
 * Writes reports/api-impact.md.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const METHODS = ['get', 'head', 'options', 'post', 'put', 'patch', 'delete'];

async function readSpec(source) {
  if (/^https?:\/\//.test(source)) {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`${source}: HTTP ${res.status}`);
    return res.json();
  }
  return JSON.parse(readFileSync(path.resolve(root, source), 'utf8'));
}

const ref = (doc, node) =>
  node?.$ref?.startsWith('#/')
    ? node.$ref
        .slice(2)
        .split('/')
        .reduce((a, k) => a?.[k], doc)
    : node;

/** Flattened view of a schema: property → type, plus required names (one level, refs resolved). */
function shape(doc, schema, depth = 0) {
  const s = ref(doc, schema) ?? {};
  if (depth > 3) return {};
  if (s.type === 'array' || s.items) return { '[]': shape(doc, s.items, depth + 1) };
  const props = {};
  for (const [k, v] of Object.entries(s.properties ?? {}))
    props[k] = ref(doc, v)?.type ?? (ref(doc, v)?.properties ? 'object' : 'any');
  return { props, required: [...(s.required ?? [])].sort((a, b) => a.localeCompare(b, 'en')) };
}

function operations(doc) {
  const ops = new Map();
  for (const [p, item] of Object.entries(doc.paths ?? {})) {
    for (const m of METHODS) {
      const op = item[m];
      if (!op) continue;
      const params = [...(item.parameters ?? []), ...(op.parameters ?? [])].map((x) => ref(doc, x));
      const body = op.requestBody && ref(doc, op.requestBody)?.content?.['application/json']?.schema;
      const responses = Object.fromEntries(
        Object.entries(op.responses ?? {}).map(([code, r]) => [
          code,
          shape(doc, ref(doc, r)?.content?.['application/json']?.schema),
        ]),
      );
      ops.set(op.operationId ?? `${m.toUpperCase()} ${p}`, {
        route: `${m.toUpperCase()} ${p}`,
        params: Object.fromEntries(params.map((x) => [`${x.in}:${x.name}`, !!x.required])),
        body: body ? shape(doc, body) : undefined,
        responses,
      });
    }
  }
  return ops;
}

/** Changes for one operation, each tagged breaking or additive. */
function compare(a, b) {
  const changes = [];
  const add = (breaking, what) => changes.push({ breaking, what });
  if (a.route !== b.route) add(true, `route ${a.route} → ${b.route}`);
  for (const [k, req] of Object.entries(b.params)) {
    if (!(k in a.params)) add(req, `${req ? 'new required' : 'new optional'} parameter ${k}`);
    else if (req && !a.params[k]) add(true, `parameter ${k} became required`);
  }
  for (const k of Object.keys(a.params)) if (!(k in b.params)) add(true, `parameter ${k} removed`);
  const reqA = a.body?.required ?? [];
  for (const r of b.body?.required ?? [])
    if (!reqA.includes(r)) add(true, `request field ${r} became required`);
  for (const code of Object.keys(a.responses))
    if (!(code in b.responses)) add(true, `response ${code} removed`);
  for (const code of Object.keys(b.responses))
    if (!(code in a.responses)) add(false, `response ${code} added`);
  for (const [code, sa] of Object.entries(a.responses)) {
    const sb = b.responses[code];
    if (!sb) continue;
    const pa = sa.props ?? sa['[]']?.props ?? {};
    const pb = sb.props ?? sb['[]']?.props ?? {};
    for (const k of Object.keys(pa)) if (!(k in pb)) add(true, `response ${code} field ${k} removed`);
    for (const [k, t] of Object.entries(pb)) {
      if (!(k in pa)) add(false, `response ${code} field ${k} added`);
      else if (pa[k] !== t) add(true, `response ${code} field ${k} type ${pa[k]} → ${t}`);
    }
  }
  return changes;
}

/** @op:<key> tags used by a client's spec files: key → [file:line]. */
function opUsage(client) {
  const usage = new Map();
  const walk = (dir) => {
    for (const e of readdirSync(dir)) {
      const full = path.join(dir, e);
      if (statSync(full).isDirectory()) walk(full);
      else if (e.endsWith('.spec.ts')) {
        readFileSync(full, 'utf8')
          .split('\n')
          .forEach((line, i) => {
            for (const m of line.matchAll(/@op:([A-Za-z][\w.-]*)/g)) {
              usage.set(m[1], [...(usage.get(m[1]) ?? []), `${path.relative(root, full)}:${i + 1}`]);
            }
          });
      }
    }
  };
  const dir = path.join(root, 'clients', client);
  if (existsSync(dir)) walk(dir);
  return usage;
}

function write(lines) {
  mkdirSync(path.join(root, 'reports'), { recursive: true });
  writeFileSync(path.join(root, 'reports/api-impact.md'), `${lines.join('\n')}\n`);
}

const client = opt('client');
if (argv.includes('--preflight')) {
  if (!opt('spec') || !client)
    throw new Error('Usage: npm run api:preflight -- --spec <spec> --client <name>');
  const ops = operations(await readSpec(opt('spec')));
  const stale = [...opUsage(client)].filter(([key]) => !ops.has(key));
  write([
    '# API preflight',
    '',
    stale.length
      ? 'Stale operation keys (renamed or removed in the spec):'
      : 'All @op keys exist in the spec.',
    ...stale.map(([k, at]) => `- \`${k}\` — ${at.join(', ')}`),
  ]);
  console.log(
    `api preflight: ${stale.length} stale @op key(s)${stale.length ? `: ${stale.map(([k]) => k).join(', ')}` : ''}`,
  );
  process.exit(stale.length ? 1 : 0);
}

if (!opt('old') || !opt('new'))
  throw new Error('Usage: npm run api:impact -- --old <spec> --new <spec> [--client <name>]');
const before = operations(await readSpec(opt('old')));
const after = operations(await readSpec(opt('new')));
const usage = client ? opUsage(client) : new Map();
const rows = [];
for (const [key, a] of before) {
  const b = after.get(key);
  if (!b) rows.push({ key, breaking: true, changes: ['operation removed'] });
  else {
    const c = compare(a, b);
    if (c.length)
      rows.push({
        key,
        breaking: c.some((x) => x.breaking),
        changes: c.map((x) => `${x.breaking ? '⚠ ' : ''}${x.what}`),
      });
  }
}
for (const key of after.keys())
  if (!before.has(key)) rows.push({ key, breaking: false, changes: ['operation added'] });
const breaking = rows.filter((r) => r.breaking);
const lines = [
  '# API contract impact',
  '',
  `${rows.length} operation(s) changed — ${breaking.length} breaking, ${rows.length - breaking.length} additive. Generated layers (L0–L2) rebuild themselves; the hand-written tests below need a look.`,
  '',
  '| Operation | Kind | Changes | Affected tests (@op) |',
  '| --- | --- | --- | --- |',
  ...rows
    .sort((x, y) => Number(y.breaking) - Number(x.breaking) || x.key.localeCompare(y.key))
    .map(
      (r) =>
        `| \`${r.key}\` | ${r.breaking ? 'breaking' : 'additive'} | ${r.changes.join('; ')} | ${(usage.get(r.key) ?? []).join(', ') || '—'} |`,
    ),
];
write(lines);
console.log(`api impact: ${rows.length} change(s), ${breaking.length} breaking → reports/api-impact.md`);
if (argv.includes('--fail-on-breaking') && breaking.length) process.exit(1);
