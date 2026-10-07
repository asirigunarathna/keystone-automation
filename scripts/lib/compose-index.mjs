/**
 * Builds src/index.ts (the public API, "@framework") for a set of modules. The IP repo's own
 * index.ts is this output for every module; client exports get only the modules they selected.
 */
export function composeIndex(modules) {
  const sorted = [...modules].sort();
  const alias = (m) => `${m.replace(/-(\w)/g, (_, c) => c.toUpperCase())}Test`;
  const lines = [
    '/**',
    ' * Public API. Client code imports only from here ("@framework"), so internals can evolve freely.',
    ' * Composed from the selected modules: one import and one export line per module.',
    ' */',
  ];
  if (sorted.length) {
    lines.push("import { mergeTests } from '@playwright/test';");
    for (const m of sorted) lines.push(`import { test as ${alias(m)} } from './modules/${m}';`);
    lines.push('', `export const test = mergeTests(${sorted.map(alias).join(', ')});`);
  } else {
    lines.push("export { test } from '@playwright/test';");
  }
  lines.push("export { expect } from '@playwright/test';", "export { z } from 'zod';", '');
  lines.push("export * from './core';");
  for (const m of sorted) lines.push(`export * from './modules/${m}';`);
  return `${lines.join('\n')}\n`;
}
