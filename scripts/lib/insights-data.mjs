/** Pure helpers of the insights loader (#530): SQL literals and inserts, product of a project. */

export const lit = (v) =>
  v === undefined || v === null || Number.isNaN(v)
    ? 'NULL'
    : typeof v === 'number' || typeof v === 'boolean'
      ? String(v)
      : `'${String(v).replaceAll("'", "''")}'`;

export const insert = (table, rows, conflict = '') =>
  rows.length
    ? `INSERT INTO ${table} (${Object.keys(rows[0]).join(', ')}) VALUES\n${rows
        .map((r) => `(${Object.values(r).map(lit).join(', ')})`)
        .join(',\n')}${conflict};\n`
    : '';

/** The product a test project exercises, from the client's profile systems (first of a kind is the default). */
export function productOf(project, systems) {
  const name = project.replace(/-isolated$/, '');
  const first = (kind) => systems.find((s) => s.kind === kind)?.name;
  if (name.startsWith('web-chromium-')) return name.slice('web-chromium-'.length);
  if (name === 'web-chromium' || (/^(mobile-|cloud-)/.test(name) && !name.startsWith('mobile-native')))
    return first('web');
  if (name.startsWith('mobile-native')) return first('mobile') ?? first('web');
  if (name.startsWith('api-')) return name.slice('api-'.length);
  if (name === 'api' || name === 'perf') return first('api');
  if (name === 'security') return first('web');
  return name;
}
