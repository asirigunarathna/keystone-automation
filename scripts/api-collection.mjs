/**
 * API layers for the client's own API tool (#501): L0–L2 from the spec as a Postman collection that
 * Newman runs and Bruno imports. Rules: scripts/lib/api-collection.mjs.
 *
 *   npx keystone api-collection --spec <file or URL> --name <system> [--out <file>] [--tags "@domain:x"]
 *
 * Writes suites/postman/<name>-layers.postman_collection.json unless --out says otherwise; run it
 * with `newman run <file> --env-var baseUrl=<API base URL>`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { postmanCollection } from './lib/api-collection.mjs';
import { toOpenApi3 } from './lib/openapi3.mjs';
import { projectRoot as root } from './lib/project.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const spec = opt('spec');
const name = opt('name');
if (!spec || !name || !/^[a-z][a-z0-9-]*$/.test(name)) {
  console.error(
    'Usage: npx keystone api-collection --spec <file or URL> --name <system> [--out <file>] [--tags "<tags>"]',
  );
  process.exit(2);
}
const text = /^https?:\/\//.test(spec)
  ? await fetch(spec).then((r) => {
      if (!r.ok) throw new Error(`${spec} answered ${r.status}`);
      return r.text();
    })
  : readFileSync(path.resolve(spec), 'utf8');
const raw = JSON.parse(text);
const doc = raw.swagger ? toOpenApi3(raw) : raw;
const collection = postmanCollection(doc, { name, tags: (opt('tags') ?? '').split(/\s+/).filter(Boolean) });
const out = path.resolve(
  opt('out') ?? path.join(root, 'suites/postman', `${name}-layers.postman_collection.json`),
);
mkdirSync(path.dirname(out), { recursive: true });
if (existsSync(out))
  console.log(`api-collection: replacing ${path.relative(root, out)} (generated, never edited)`);
writeFileSync(out, `${JSON.stringify(collection, null, 2)}\n`);
console.log(
  `api-collection: ${collection.item.length} operations with L0–L2 checks → ${path.relative(root, out)}`,
);
