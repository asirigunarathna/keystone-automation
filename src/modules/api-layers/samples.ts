import { deref, type Json } from './openapi';

const UNIQUE = /(name|email|username|login|title|code|slug)$/i;

/** Deterministic example value for a schema: example, default, first enum, else a typed placeholder. */
export function sample(doc: Json, schema: Json, run: string, field = '', depth = 0): Json {
  const s = deref(doc, schema) ?? {};
  if (depth > 6) return null;
  if (s.example !== undefined) return unique(s.example, field, run, s.pattern);
  if (s.default !== undefined) return s.default;
  if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
  const type = Array.isArray(s.type) ? s.type.find((t: string) => t !== 'null') : s.type;
  if (s.allOf) return Object.assign({}, ...s.allOf.map((x: Json) => sample(doc, x, run, field, depth + 1)));
  if (s.oneOf || s.anyOf) return sample(doc, (s.oneOf ?? s.anyOf)[0], run, field, depth + 1);
  if (type === 'object' || s.properties) {
    const out: Record<string, Json> = {};
    for (const [k, v] of Object.entries<Json>(s.properties ?? {})) out[k] = sample(doc, v, run, k, depth + 1);
    return out;
  }
  if (type === 'array') return [sample(doc, s.items ?? {}, run, field, depth + 1)];
  if (type === 'integer') return s.minimum ?? 1;
  if (type === 'number') return s.minimum ?? 1.5;
  if (type === 'boolean') return true;
  const byFormat: Record<string, string> = {
    email: `qa+${run}@example.com`,
    date: '2026-01-01',
    'date-time': '2026-01-01T00:00:00Z',
    uuid: '00000000-0000-4000-8000-000000000000',
    uri: 'https://example.com/',
  };
  return unique(byFormat[s.format] ?? 'keystone', field, run, s.pattern);
}

const letters = (run: string) => run.replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!);

/**
 * Fields that are usually unique get a run suffix so repeated runs never collide (#267), in a
 * form the field's pattern accepts: "-run", else letters only, else the value unchanged.
 */
function unique(value: Json, field: string, run: string, pattern?: string): Json {
  if (typeof value !== 'string' || !UNIQUE.test(field) || value.includes('@')) return value;
  let re: RegExp | undefined;
  try {
    re = pattern ? new RegExp(pattern, 'u') : undefined;
  } catch {
    re = undefined;
  }
  const candidates = [`${value}-${run}`, `${value}${letters(run)}`, `${value} ${letters(run)}`];
  return candidates.find((c) => !re || re.test(c)) ?? value;
}

/** Path with parameters filled from examples or schemas; query parameters likewise. */
export function requestParts(doc: Json, op: { path: string; parameters: Json[] }, run: string) {
  let url = op.path;
  const query: Record<string, string> = {};
  const headers: Record<string, string> = {};
  for (const p of op.parameters) {
    const value = p.example ?? (p.schema ? sample(doc, p.schema, run, p.name) : 'keystone');
    const text = Array.isArray(value) ? value.join(',') : String(value);
    if (p.in === 'path') url = url.replace(`{${p.name}}`, encodeURIComponent(text));
    else if (p.in === 'query' && p.required) query[p.name] = text;
    else if (p.in === 'header' && p.required) headers[p.name] = text;
  }
  return { url: url.replace(/^\//, ''), query, headers };
}
