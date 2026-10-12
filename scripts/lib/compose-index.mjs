/**
 * Builds src/index.ts (the public API, "@framework") for a set of modules. The IP repo's own
 * index.ts is this output for every module; client exports get only the modules they selected.
 */
export function composeIndex(modules) {
  const sorted = [...modules].sort((a, b) => a.localeCompare(b, 'en'));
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
    lines.push("import { guardKnownFailures } from './runner/known-failures';");
    lines.push("import { guardTags } from './runner/tag-guard';");
    lines.push(
      '',
      `export const test = guardKnownFailures(guardTags(mergeTests(${sorted.map(alias).join(', ')})));`,
    );
  } else {
    lines.push(
      "import { test as base } from '@playwright/test';",
      "import { guardTags } from './runner/tag-guard';",
    );
    lines.push('', 'export const test = guardTags(base);');
  }
  lines.push(
    "export { expect } from '@playwright/test';",
    "export type { Locator, Page } from '@playwright/test';",
    "export { z } from 'zod';",
    '',
  );
  lines.push("export * from './core';", "export { step } from './runner/steps';");
  for (const m of sorted) lines.push(`export * from './modules/${m}';`);
  return `${lines.join('\n')}\n`;
}
