/**
 * Renders the canonical product sources from the internal Agent Skill into docs/product.
 *
 *   npm run product:docs            regenerate the human-readable Markdown views
 *   node scripts/product-docs.mjs --check   validate the views without writing
 *
 * The skill references are authoritative. The generated capability landscape is owned by
 * catalogue/landscape.json and is checked separately by catalogue-doc.mjs.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'skills/keystone-product/references');
const outputDir = path.join(root, 'docs/product');
const checkOnly = process.argv.includes('--check');
const chapters = [
  'README.md',
  'vision-strategy.md',
  'capabilities.md',
  'portfolio.md',
  'product-journey.md',
  'qaops.md',
  'srs.md',
  'gap-analysis.md',
  'expansion.md',
  'plan.md',
];

function render(file) {
  return readFileSync(path.join(sourceDir, file), 'utf8')
    .replaceAll('../../../docs/product/', '')
    .replaceAll('../../../docs/', '../')
    .replaceAll('../../../catalogue/', '../../catalogue/')
    .replaceAll('../../../rules/', '../../rules/')
    .replaceAll('../../../knowledge/', '../../knowledge/')
    .replaceAll('../../../scripts/', '../../scripts/');
}

function withoutLandscape(markdown) {
  const start = '<!-- landscape:start';
  const end = '<!-- landscape:end -->';
  const from = markdown.indexOf(start);
  const to = markdown.indexOf(end);
  if (from === -1 && to === -1) return markdown;
  if (from === -1 || to < from) throw new Error('unmatched generated landscape markers');
  const lineStart = markdown.lastIndexOf('\n', from);
  const lineEnd = markdown.indexOf('\n', to);
  return `${markdown.slice(0, lineStart + 1)}${markdown.slice(lineEnd + 1)}`;
}

let failed = false;
for (const file of chapters) {
  const output = path.join(outputDir, file);
  const expected = render(file);
  if (checkOnly) {
    if (
      !existsSync(output) ||
      withoutLandscape(readFileSync(output, 'utf8')) !== withoutLandscape(expected)
    ) {
      console.error(`stale generated product document: docs/product/${file}; run npm run product:docs`);
      failed = true;
    }
  } else {
    mkdirSync(outputDir, { recursive: true });
    writeFileSync(output, expected);
    console.log(`generated docs/product/${file}`);
  }
}
if (failed) process.exit(1);
