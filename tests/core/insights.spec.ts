import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// The insights loader (#530): every case lands on its product; values are always safe SQL.
const load = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/insights-data.mjs')).href)) as {
    lit: (v: unknown) => string;
    insert: (table: string, rows: Record<string, unknown>[], conflict?: string) => string;
    productOf: (project: string, systems: { name: string; kind: string }[]) => string;
  };
const SYSTEMS = [
  { name: 'forge-shop-web', kind: 'web' },
  { name: 'forge-orders-api', kind: 'api' },
  { name: 'forge-web', kind: 'web' },
  { name: 'forge-api', kind: 'api' },
  { name: 'forge-mobile', kind: 'mobile' },
];

test('every test project maps to the product it exercises', async () => {
  const { productOf } = await load();
  expect(
    [
      'web-chromium',
      'web-chromium-forge-web',
      'api',
      'api-forge-api',
      'api-isolated',
      'perf',
      'security',
      'mobile-pixel-7',
      'mobile-native-android-keystone-pixel',
      'web-chromium-forge-web-isolated',
    ].map((p) => productOf(p, SYSTEMS)),
  ).toEqual([
    'forge-shop-web',
    'forge-web',
    'forge-orders-api',
    'forge-api',
    'forge-orders-api',
    'forge-orders-api',
    'forge-shop-web',
    'forge-shop-web',
    'forge-mobile',
    'forge-web',
  ]);
});

test('values become safe SQL literals and rows one insert', async () => {
  const { lit, insert } = await load();
  expect([
    lit("O'Brien; DROP TABLE x"),
    lit(3),
    lit(true),
    lit(null),
    lit(undefined),
    lit(Number.NaN),
  ]).toEqual(["'O''Brien; DROP TABLE x'", '3', 'true', 'NULL', 'NULL', 'NULL']);
  expect(insert('quality.defects', [{ id: 'ACME-1', severity: 'high' }], ' ON CONFLICT DO NOTHING')).toBe(
    "INSERT INTO quality.defects (id, severity) VALUES\n('ACME-1', 'high') ON CONFLICT DO NOTHING;\n",
  );
  expect(insert('quality.defects', [])).toBe('');
});

test('every client gets its own dashboard, every client query filtered to it (#557)', async () => {
  const { dashboards } = (await import(
    pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/insights-dashboards.mjs')).href
  )) as {
    dashboards: (input: object) => {
      name: string;
      tabs?: { cards: { query?: { 'source-table'?: number; filter?: unknown } }[] }[];
    }[];
  };
  // A fake metadata catalogue: every table has a client column in the quality schema.
  let next = 1;
  const ids = new Map<string, number>();
  const idOf = (key: string) => ids.get(key) ?? (ids.set(key, next++), next - 1);
  const table = (schema: string, name: string) => ({
    id: idOf(`${schema}.${name}`),
    fields: schema === 'quality' ? [{ name: 'client' }] : [],
  });
  const field = (schema: string, name: string, column: string) => idOf(`${schema}.${name}.${column}`);
  const clients = [
    { client: 'acme', display: 'Acme', short: 'forge' },
    { client: 'globex', display: 'Globex', short: 'retail' },
  ];
  const [acme, globex, keystone] = dashboards({ table, field, clients });
  expect([acme?.name, globex?.name, keystone?.name]).toEqual([
    'Acme · forge portfolio QA health',
    'Globex · retail portfolio QA health',
    'Keystone 360',
  ]);
  const filters = (d: typeof acme) =>
    (d?.tabs ?? []).flatMap((t) => t.cards).map((c) => JSON.stringify(c.query?.filter ?? null));
  expect(filters(globex).filter((f) => f.includes('"globex"')).length).toBeGreaterThan(10);
  expect(filters(globex).some((f) => f.includes('"acme"'))).toBe(false);
  expect(JSON.stringify(globex)).not.toContain('Acme');
});
