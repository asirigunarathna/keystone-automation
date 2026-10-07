import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const name = process.argv[2];
if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) {
  console.error('Usage: npm run new:client -- <kebab-case-name>');
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, '..');
const target = path.join(root, 'clients', name);
if (existsSync(target)) {
  console.error(`clients/${name} already exists`);
  process.exit(1);
}

cpSync(path.join(root, 'clients', '_template'), target, { recursive: true });

const replaceIn = (dir) => {
  for (const entry of readdirSync(dir)) {
    const file = path.join(dir, entry);
    if (statSync(file).isDirectory()) replaceIn(file);
    else writeFileSync(file, readFileSync(file, 'utf8').replaceAll('__CLIENT__', name));
  }
};
replaceIn(target);

console.log(`Created clients/${name}. Next: edit client.config.ts, then CLIENT=${name} npm test`);
