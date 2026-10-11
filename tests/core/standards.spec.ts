import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// The standards matrix (#548): every recognised standard is either cited by a rule or planned on a card.
const read = (file: string) => JSON.parse(readFileSync(path.join(PROJECT_ROOT, file), 'utf8'));

test('every recognised standard is cited by a rule or planned on a card', () => {
  const sources = readdirSync(path.join(PROJECT_ROOT, 'rules'))
    .filter((f) => f.endsWith('.json'))
    .flatMap((f) => {
      const d = read(`rules/${f}`);
      return (d.rules ?? d) as { sources?: string[] }[];
    })
    .flatMap((r) => r.sources ?? []);
  const standards = read('catalogue/standards.json').standards as {
    id: string;
    match: string[];
    card?: string;
  }[];
  expect(new Set(standards.map((s) => s.id)).size).toBe(standards.length);
  const unplanned = standards.filter(
    (s) => !s.card && !sources.some((src) => s.match.some((m) => src.includes(m))),
  );
  expect(unplanned.map((s) => s.id)).toEqual([]);
});
