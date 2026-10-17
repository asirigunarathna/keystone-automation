/**
 * Catalogue data for the client tools: from the runtime's sealed IP when installed (ADR 0022), from
 * catalogue/ in the Keystone repository. Never a readable catalogue file in a client's install.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

// Installed: <runtime>/cli/lib → <runtime>/core/ip.js. Source: scripts/lib → catalogue/.
const sealedModule = path.join(import.meta.dirname, '../../core/ip.js');
const sourceDir = path.join(import.meta.dirname, '../../catalogue');

/** One catalogue file by its path under catalogue/ (e.g. market/tool-health.json), or the fallback. */
export function catalogueData(file, fallback) {
  if (existsSync(sealedModule)) {
    const ip = createRequire(import.meta.url)(sealedModule).bundledIp();
    if (ip) return ip.catalogue[path.basename(file)] ?? fallback;
  }
  const source = path.join(sourceDir, file);
  return existsSync(source) ? JSON.parse(readFileSync(source, 'utf8')) : fallback;
}
