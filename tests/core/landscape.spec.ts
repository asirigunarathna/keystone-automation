import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PARITY_LEVELS, PROJECT_ROOT } from '../../src/core';

// The tool landscape (ADR 0019, #497): every recognised tool per QA/QE branch, as peers.
interface Tool {
  name: string;
  licence: string;
  level?: string;
  status?: string;
}
interface Branch {
  key: string;
  name: string;
  group: string;
  capability?: string;
  keystoneStatus?: string;
  tools: Tool[];
  cards: string[];
}
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, file), 'utf8')) as T;
const landscape = read<{ groups: { key: string }[]; branches: Branch[] }>('catalogue/landscape.json');
const norm = (s: string) => s.toLowerCase().replaceAll(/[^a-z0-9]/g, '');

test('every branch keeps an open-source or free tool, and every entry is well formed', () => {
  const groups = new Set(landscape.groups.map((g) => g.key));
  const keys = new Set<string>();
  for (const b of landscape.branches) {
    expect(keys.has(b.key), `duplicate branch ${b.key}`).toBe(false);
    keys.add(b.key);
    expect(groups.has(b.group), `${b.name}: unknown group ${b.group}`).toBe(true);
    expect(
      b.tools.some((t) => t.licence !== 'commercial'),
      `${b.name} has no open-source or free tool (ADR 0017)`,
    ).toBe(true);
    for (const t of b.tools) {
      expect(['open-source', 'free-tier', 'source-available', 'commercial'], `${t.name}`).toContain(
        t.licence,
      );
      expect([undefined, ...PARITY_LEVELS.slice(1)], `${t.name}`).toContain(t.level);
      expect([undefined, 'built', 'partial'], `${t.name}`).toContain(t.status);
    }
    expect([undefined, 'partial'], `${b.name} keystoneStatus`).toContain(b.keystoneStatus);
    for (const c of b.cards) expect(c).toMatch(/^#\d+$/);
  }
});

test('the capability catalogue names only tools the landscape lists for that branch', () => {
  const { capabilities } = read<{
    capabilities: { key: string; alternatives: { tool: string }[] }[];
  }>('catalogue/capabilities.json');
  for (const b of landscape.branches.filter((x) => x.capability)) {
    const cap = capabilities.find((c) => c.key === b.capability);
    expect(cap, `${b.name} links to unknown capability ${b.capability}`).toBeDefined();
    const tools = b.tools.map((t) => norm(t.name));
    for (const alt of cap?.alternatives ?? [])
      expect(
        tools.some((t) => t.includes(norm(alt.tool))),
        `${alt.tool} (capability ${cap?.key}) is missing from the ${b.name} branch`,
      ).toBe(true);
  }
});
