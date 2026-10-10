import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { listModules, PROJECT_ROOT } from '../../src/core';
import * as shipped from '../../src/adapters';
import '../../src/index';

/** ADR 0017: every integration category keeps an open-source or free option, and the catalogue stays true. */
interface Option {
  adapter?: string;
  template?: string;
  tool: string;
  licence: 'open-source' | 'free-tier' | 'commercial';
  status: 'built' | 'planned';
  card: string;
}
interface Category {
  key: string;
  options: Option[];
  pending?: { card: string; reason: string };
}
const { categories } = JSON.parse(
  fs.readFileSync(path.join(PROJECT_ROOT, 'catalogue/integrations.json'), 'utf8'),
) as { categories: Category[] };

const free = (o: Option) => o.licence !== 'commercial' && o.status === 'built';

test('every category offers a built open-source or free option, or names the card bringing one', () => {
  const missing = categories.filter((c) => !c.options.some(free) && !c.pending).map((c) => c.key);
  expect(missing).toEqual([]);
  // A pending category must not hide a built free option it already has: drop pending once built.
  expect(categories.filter((c) => c.pending && c.options.some(free)).map((c) => c.key)).toEqual([]);
});

test('every adapter in the catalogue is registered, and every registered integration is in it', () => {
  // Shipped adapters only: other tests in the same worker register test-only ones.
  const adapters = Object.values(shipped).map((a) => a.name);
  const registered = new Set([...adapters, ...listModules().map((m) => m.name)]);
  const catalogued = categories.flatMap((c) =>
    c.options.filter((o) => o.status === 'built' && o.adapter).map((o) => o.adapter!),
  );
  expect(catalogued.filter((a) => !registered.has(a))).toEqual([]);
  expect(adapters.filter((a) => !catalogued.includes(a))).toEqual([]);
});

test('built templates exist and cards are referenced', () => {
  const options = categories.flatMap((c) => c.options);
  expect(options.filter((o) => !/^#\d+$/.test(o.card)).map((o) => o.tool)).toEqual([]);
  const templates = options.filter((o) => o.template && o.status === 'built').map((o) => o.template!);
  expect(templates.filter((t) => !fs.existsSync(path.join(PROJECT_ROOT, t)))).toEqual([]);
});
