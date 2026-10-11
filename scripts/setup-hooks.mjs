import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { tool } from './lib/bin.mjs';

const root = path.resolve(import.meta.dirname, '..');
const hooksDir = path.join(root, '.githooks');

if (!existsSync(path.join(root, '.git'))) process.exit(0);

for (const hook of readdirSync(hooksDir)) chmodSync(path.join(hooksDir, hook), 0o755);
execFileSync(tool('git'), ['config', 'core.hooksPath', '.githooks'], { cwd: root });
