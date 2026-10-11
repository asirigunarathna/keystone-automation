/**
 * Generated API clients and L3 scaffolds (#255, rule AUT-006). Deterministic, no AI.
 *
 *   npm run api:client -- --spec <file|url> --client <name> --domain <domain>
 *                         [--tag <openapi tag>] [--strip-prefix /api] [--name <base>]
 *                         [--scaffold <operationId,...>]
 *
 * Writes into clients/<client>/domains/<domain>/ (the repo root in a client framework repo; there
 * run it as npx keystone api-client):
 *   api/<name>.generated.ts      zod schemas for the spec's components and one typed function per
 *                                operation on the api client — regenerated freely, never edited
 *   tests/api/<op>.scaffold.ts   an L3 starter per operation with its @op tag — created once,
 *                                not run until renamed to .spec.ts with a real assertion (TQA-001);
 *                                for every operation of a small spec (≤ 20), otherwise only for the
 *                                operations named with --scaffold, so a large API never floods the repo
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { toOpenApi3 } from './lib/openapi3.mjs';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';
const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const [source, client, domain] = [opt('spec'), opt('client'), opt('domain')];
if (!source || !client || !domain) {
  console.error(
    'Usage: npm run api:client -- --spec <file|url> --client <name> --domain <domain> [--tag t] [--strip-prefix /api]',
  );
  process.exit(1);
}
const tag = opt('tag');
const strip = opt('strip-prefix') ?? '';
const base = opt('name') ?? domain;

// Swagger 2.0 specs are read as OpenAPI 3 (#465).
const doc = toOpenApi3(
  /^https?:\/\//.test(source)
    ? await (await fetch(source)).json()
    : JSON.parse(readFileSync(path.resolve(root, source), 'utf8')),
);

const pascal = (s) => s.replace(/(^|[^A-Za-z0-9])([A-Za-z0-9])/g, (_, __, c) => c.toUpperCase());
const camel = (s) => pascal(s).replace(/^./, (c) => c.toLowerCase());
const refName = (r) => r.split('/').pop();
const schemaConst = (name) => `${pascal(name)}Schema`;

// ---- JSON Schema → zod (subset, deterministic) ----
const emitted = new Set();
function zod(s, depth = 0) {
  if (!s || depth > 8) return 'z.unknown()';
  if (s.$ref) {
    const n = refName(s.$ref);
    return emitted.has(n) ? schemaConst(n) : `z.lazy(() => ${schemaConst(n)})`;
  }
  let out;
  if (s.allOf) {
    const [first, ...rest] = s.allOf;
    out = zod(first, depth + 1);
    for (const part of rest) {
      out += part.$ref
        ? `.extend(${schemaConst(refName(part.$ref))}.shape)`
        : `.extend(${shape(part, depth + 1)})`;
    }
  } else if (s.oneOf || s.anyOf) {
    const parts = (s.oneOf ?? s.anyOf).map((x) => zod(x, depth + 1));
    out = parts.length === 1 ? parts[0] : `z.union([${parts.join(', ')}])`;
  } else if (Array.isArray(s.enum)) {
    out = s.enum.every((v) => typeof v === 'string')
      ? `z.enum(${JSON.stringify(s.enum)})`
      : `z.union([${s.enum.map((v) => `z.literal(${JSON.stringify(v)})`).join(', ')}])`;
  } else {
    const type = Array.isArray(s.type) ? s.type.find((t) => t !== 'null') : s.type;
    if (type === 'object' || s.properties) out = `z.object(${shape(s, depth + 1)})`;
    else if (type === 'array') out = `z.array(${zod(s.items, depth + 1)})`;
    else if (type === 'integer')
      out = `z.number().int()${s.minimum !== undefined ? `.min(${s.minimum})` : ''}${s.maximum !== undefined ? `.max(${s.maximum})` : ''}`;
    else if (type === 'number') out = 'z.number()';
    else if (type === 'boolean') out = 'z.boolean()';
    else if (type === 'string') {
      const byFormat = {
        email: 'z.email()',
        uuid: 'z.uuid()',
        'date-time': 'z.iso.datetime({ offset: true })',
        date: 'z.iso.date()',
        uri: 'z.url()',
      };
      out = byFormat[s.format] ?? 'z.string()';
      if (!byFormat[s.format]) {
        if (s.minLength !== undefined) out += `.min(${s.minLength})`;
        if (s.maxLength !== undefined) out += `.max(${s.maxLength})`;
        if (s.pattern) out += `.regex(new RegExp(${JSON.stringify(s.pattern)}, 'u'))`;
      }
    } else out = 'z.unknown()';
  }
  const nullable = s.nullable || (Array.isArray(s.type) && s.type.includes('null'));
  return nullable ? `${out}.nullable()` : out;
}
function shape(s, depth) {
  const req = new Set(s.required ?? []);
  const fields = Object.entries(s.properties ?? {}).map(
    ([k, v]) =>
      `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${zod(v, depth)}${req.has(k) ? '' : '.optional()'}`,
  );
  return `{ ${fields.join(', ')} }`;
}

/** Component schemas in dependency order (refs first); cycles fall back to z.lazy. */
function orderedSchemas() {
  const all = doc.components?.schemas ?? {};
  const order = [];
  const state = new Map();
  const visit = (n) => {
    if (state.get(n) === 'done' || state.get(n) === 'visiting') return;
    state.set(n, 'visiting');
    for (const m of JSON.stringify(all[n]).matchAll(/"\$ref":"#\/components\/schemas\/([^"]+)"/g))
      if (all[m[1]]) visit(m[1]);
    state.set(n, 'done');
    order.push(n);
  };
  Object.keys(all)
    .sort((a, b) => a.localeCompare(b, 'en'))
    .forEach(visit);
  return order.map((n) => [n, all[n]]);
}

/** Follows a response $ref into the document, so shared responses keep their schema. */
function resolveResponse(response, depth = 0) {
  const ref = response?.$ref;
  if (typeof ref !== 'string' || depth > 5 || !ref.startsWith('#/')) return response;
  const target = ref
    .slice(2)
    .split('/')
    .reduce((node, key) => node?.[key], doc);
  return target === undefined ? response : resolveResponse(target, depth + 1);
}

// ---- operations ----
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const ops = [];
for (const [p, item] of Object.entries(doc.paths ?? {})) {
  for (const m of METHODS) {
    const op = item[m];
    if (!op || (tag && !(op.tags ?? []).includes(tag))) continue;
    const params = [...(item.parameters ?? []), ...(op.parameters ?? [])];
    const ok = Object.entries(op.responses ?? {}).find(([c]) => /^2/.test(c));
    // Shared responses (#/components/responses/…) carry the schema in components (#465).
    if (ok) ok[1] = resolveResponse(ok[1]);
    ops.push({
      key: op.operationId ?? camel(`${m} ${p}`),
      method: m,
      path: p.startsWith(strip) ? p.slice(strip.length) : p,
      pathParams: params.filter((x) => x.in === 'path').map((x) => x.name),
      status: ok ? Number(ok[0]) : undefined,
      schema: ok?.[1]?.content?.['application/json']?.schema,
      summary: op.summary ?? '',
    });
  }
}
if (!ops.length) {
  console.error(`No operations${tag ? ` with tag "${tag}"` : ''} in the spec`);
  process.exit(1);
}

const lines = [
  `// Generated from OpenAPI by Keystone (npm run api:client); do not edit — regenerate instead (AUT-006).`,
  `// Source: ${source}${tag ? ` · tag: ${tag}` : ''}`,
  `import { z, type ApiClient, type RequestOptions } from '@framework';`,
  '',
];
for (const [name, s] of orderedSchemas()) {
  const expr = zod(s);
  // A schema in a reference cycle (Repository.parent → Repository) cannot infer its own type:
  // annotated loosely so the client compiles, still validated in full at run time (#465).
  const recursive = expr.includes('z.lazy(');
  lines.push(
    ...(recursive
      ? [
          '// Recursive: typed loosely, validated in full.',
          '// eslint-disable-next-line @typescript-eslint/no-explicit-any',
        ]
      : []),
    `export const ${schemaConst(name)}${recursive ? ': z.ZodType<any>' : ''} = ${expr};`,
    `export type ${pascal(name)} = z.infer<typeof ${schemaConst(name)}>;`,
    '',
  );
  emitted.add(name);
}
lines.push(`/** Typed calls for ${domain}: one per operation, validating 2xx bodies against the spec. */`);
lines.push(`export const ${camel(base)}Api = (api: ApiClient) => ({`);
for (const o of ops) {
  const args = o.pathParams.map((p) => `${camel(p)}: string | number`);
  const url = o.path.replace(/^\//, '').replace(/\{([^{}]{1,100})\}/g, (_, p) => `\${${camel(p)}}`);
  const schemaOpt = o.schema ? `schema: ${zod(o.schema)}, ` : '';
  const status = o.status ? `expectStatus: ${o.status}, ` : '';
  lines.push(
    `  /** ${o.summary.replace(/\*\//g, '') || o.key} (@op:${o.key}) */`,
    `  ${camel(o.key)}: (${[...args, 'options: RequestOptions = {}'].join(', ')}) =>`,
    `    api.${o.method === 'delete' ? 'delete' : o.method}(\`${url}\`, { ${schemaOpt}${status}...options }),`,
  );
}
lines.push('});', '');

// clients/<client>/ in the Keystone repo, the repository root in a client framework repo (#429).
const dir = path.join(workspaceOf(client), 'domains', domain);
mkdirSync(path.join(dir, 'api'), { recursive: true });
const generated = path.join(dir, 'api', `${base}.generated.ts`);
writeFileSync(generated, lines.join('\n'));

let scaffolds = 0;
mkdirSync(path.join(dir, 'tests', 'api'), { recursive: true });
// A starter per operation helps a small API; a large one (Gitea: 183 in one tag) gets them on request (#465).
const SCAFFOLD_ALL = 20;
const wanted = opt('scaffold')?.split(',').filter(Boolean);
const toScaffold = wanted ? ops.filter((o) => wanted.includes(o.key)) : ops.length <= SCAFFOLD_ALL ? ops : [];
for (const o of toScaffold) {
  const file = path.join(dir, 'tests', 'api', `${o.key}.scaffold.ts`);
  if (existsSync(file)) continue;
  writeFileSync(
    file,
    `// Scaffold (not run): rename to ${o.key}.spec.ts and replace the assertion with a real business rule (TQA-001).
import { expect, test } from '@framework';
import { ${camel(base)}Api } from '../../api/${base}.generated';

test('${o.key} <rule under test>', { tag: ['@regression', '@domain:${domain}', '@layer:L3', '@op:${o.key}'] }, async ({ api }) => {
  const res = await ${camel(base)}Api(api).${camel(o.key)}(${o.pathParams.map(() => "'<id>'").join(', ')});
  expect(res.status).toBe(${o.status ?? 200});
});
`,
  );
  scaffolds += 1;
}
console.log(
  `api client: ${ops.length} operations, ${emitted.size} schemas → ${path.relative(root, generated)}; ${scaffolds} new scaffold(s)${
    !wanted && ops.length > SCAFFOLD_ALL
      ? ` (large API: name the operations to start with, --scaffold op1,op2)`
      : ''
  }`,
);
