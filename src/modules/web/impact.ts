import fs from 'node:fs';
import path from 'node:path';

export interface UiImpact {
  /** Ui objects and flows that depend on the screen, nearest first. */
  code: string[];
  /** Spec files that reach the screen through imports, with their test titles. */
  tests: { file: string; titles: string[] }[];
}

const IMPORT = /from\s+'(\.{1,2}\/[^']+)'/g;
const TITLE = /\btest\(\s*['`]([^'`]+)['`]/g;

function tsFiles(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) tsFiles(full, out);
    else if (e.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

/**
 * Static impact of a screen change (#110): every client file that imports the screen's generated
 * or wrapper object, directly or through flows, and the tests at the end of those chains.
 */
export function uiImpact(clientDir: string, screenFile: string, root = clientDir): UiImpact {
  const files = tsFiles(clientDir);
  const importers = new Map<string, string[]>();
  for (const f of files) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(IMPORT)) {
      const target = path.resolve(path.dirname(f), m[1]!).replace(/\.ts$/, '') + '.ts';
      importers.set(target, [...(importers.get(target) ?? []), f]);
    }
  }
  const start = [
    screenFile.replace(/\.screen\.json$/, '.generated.ts'),
    screenFile.replace(/\.screen\.json$/, '.page.ts'),
  ];
  const seen = new Set<string>(start);
  const queue = [...start];
  while (queue.length) {
    for (const next of importers.get(queue.shift()!) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  const rel = (f: string) => path.relative(root, f).split(path.sep).join('/');
  const reached = [...seen].filter((f) => fs.existsSync(f));
  return {
    code: reached.filter((f) => !f.endsWith('.spec.ts')).map(rel),
    tests: reached
      .filter((f) => f.endsWith('.spec.ts'))
      .map((f) => ({
        file: rel(f),
        titles: [...fs.readFileSync(f, 'utf8').matchAll(TITLE)].map((m) => m[1]!),
      }))
      .sort((a, b) => a.file.localeCompare(b.file)),
  };
}
