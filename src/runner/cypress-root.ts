import fs from 'node:fs';
import path from 'node:path';

/**
 * Cypress runs plugins from its own project folder (e.g. suites/cypress/<repo>), not the client
 * framework's root. Before the core loads, point it at the nearest folder with client.config.ts
 * (#72). An explicit KEYSTONE_ROOT wins.
 */
export function frameworkRoot(from: string): string | undefined {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'client.config.ts'))) return dir;
    if (path.dirname(dir) === dir) return undefined;
  }
}

if (!process.env.KEYSTONE_ROOT) {
  const root = frameworkRoot(process.cwd());
  if (root) process.env.KEYSTONE_ROOT = root;
}
