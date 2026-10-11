/**
 * Renders the product set (docs/product) into one versioned PDF book.
 *
 *   npm run product:book            render docs/product/keystone-product-book-v<version>.pdf, validate,
 *                                   archive it in docs/product/versions/
 *   node scripts/product-book.mjs --check   validate only (npm run verify)
 *
 * The Markdown chapters stay the single source: this script redraws the requirement-status chart
 * from the SRS, converts the chapters (the Markdown subset they use: headings, paragraphs, lists,
 * tables, images, links, emphasis, code; HTML comments are dropped) and prints them with the local
 * Playwright Chromium. The version, date and change come from docs/product/README.md.
 *
 * Version control: every published version is archived and never rewritten. versions/index.json
 * records each version's source fingerprint; content that differs from the published version under
 * the same number fails until the README gains a new version and its history row.
 */
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'docs/product');
const versionsDir = path.join(dir, 'versions');
const indexFile = path.join(versionsDir, 'index.json');
const checkOnly = process.argv.includes('--check');
const chapters = [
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

const read = (file) => readFileSync(path.join(dir, file), 'utf8');
const escapeHtml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const slug = (s) =>
  s
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '');
const chapterId = (file) => `ch-${file.replace(/\.md$/, '')}`;

// ---- requirement status chart -------------------------------------------------------------

function srsStatusChart(srs) {
  const areas = new Map();
  for (const line of srs.split('\n')) {
    const m = /^\|\s*([A-Z]{3})-\d+\s*\|[^|]*\|\s*([A-Za-z]+)/.exec(line);
    if (!m) continue;
    const [, area, status] = m;
    const counts = areas.get(area) ?? { Built: 0, Partial: 0, Missing: 0 };
    counts[status] = (counts[status] ?? 0) + 1;
    areas.set(area, counts);
  }
  const colours = { Built: '#15803d', Partial: '#b45309', Missing: '#b91c1c' };
  const unit = 70;
  const rows = [...areas.entries()];
  const height = 70 + rows.length * 30;
  const totals = { Built: 0, Partial: 0, Missing: 0 };
  const bars = rows.map(([area, counts], i) => {
    const y = 50 + i * 30;
    let x = 90;
    const parts = Object.entries(colours).map(([status, colour]) => {
      const n = counts[status];
      totals[status] += n;
      if (!n) return '';
      const rect = `<rect x='${x}' y='${y}' width='${n * unit - 2}' height='22' rx='3' fill='${colour}'/><text x='${x + (n * unit) / 2}' y='${y + 15}' font-size='11' fill='#fff' text-anchor='middle'>${n}</text>`;
      x += n * unit;
      return rect;
    });
    return `<text x='80' y='${y + 15}' font-size='12' text-anchor='end' fill='#0f172a'>${area}</text>${parts.join('')}`;
  });
  const legend = Object.entries(colours)
    .map(
      ([status, colour], i) =>
        `<rect x='${560 + i * 130}' y='14' width='14' height='14' rx='2' fill='${colour}'/><text x='${580 + i * 130}' y='26' font-size='12' fill='#0f172a'>${status} ${totals[status]}</text>`,
    )
    .join('');
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 960 ${height}' width='960' height='${height}' font-family='Helvetica Neue, Helvetica, Arial, sans-serif'>
<rect width='960' height='${height}' fill='#ffffff'/>
<text x='30' y='28' font-size='15' font-weight='bold' fill='#1e3a5f'>Requirement status by area (from the SRS)</text>${legend}
${bars.join('\n')}
</svg>
`;
}

// ---- Markdown subset ----------------------------------------------------------------------

function inline(text) {
  const codes = [];
  let s = text.replaceAll(/`([^`]+)`/g, (_, c) => `\uE000${codes.push(escapeHtml(c)) - 1}\uE000`);
  s = escapeHtml(s);
  s = s.replaceAll(/\[([^\]\n]{1,200})\]\(([^()\s]{1,300})\)/g, (_, label, href) => {
    const [file] = href.split('#');
    const target = chapters.includes(file) ? `#${chapterId(file)}` : href;
    return `<a href="${target}">${label}</a>`;
  });
  s = s.replaceAll(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replaceAll(/(^|[\s(])_([^_]+)_(?=[\s.,;:)]|$)/g, '$1<em>$2</em>');
  return s.replaceAll(/\uE000(\d+)\uE000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

function image(alt, src) {
  const svg = readFileSync(path.join(dir, src));
  return `<figure><img alt="${escapeHtml(alt)}" src="data:image/svg+xml;base64,${svg.toString('base64')}"></figure>`;
}

function markdown(md, file) {
  const lines = md.split('\n');
  const html = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const heading = /^(#{1,4}) (.*)$/.exec(line);
    const img = /^!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(line);
    if (!line.trim()) {
      i++;
    } else if (line.trim().startsWith('<!--')) {
      // Generator markers and notes are for editors, never for readers.
      while (i < lines.length && !lines[i].includes('-->')) i++;
      i++;
    } else if (heading) {
      const level = heading[1].length;
      const id = level === 1 ? chapterId(file) : `${chapterId(file)}-${slug(heading[2])}`;
      html.push(`<h${level} id="${id}">${inline(heading[2])}</h${level}>`);
      i++;
    } else if (img) {
      html.push(image(img[1], img[2]));
      i++;
    } else if (line.startsWith('|') && /^\|\s*:?-{3,}/.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      const align = cells(lines[i + 1]).map((c) =>
        c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : 'left',
      );
      i += 2;
      const body = [];
      while (lines[i]?.startsWith('|')) body.push(cells(lines[i++]));
      const row = (cols, tag) =>
        `<tr>${cols.map((c, k) => `<${tag}${c.length <= 10 ? ' class="id"' : ''} style="text-align:${align[k]}">${inline(c)}</${tag}>`).join('')}</tr>`;
      html.push(
        `<table><thead>${row(head, 'th')}</thead><tbody>${body.map((r) => row(r, 'td')).join('')}</tbody></table>`,
      );
    } else if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const items = [];
      while (i < lines.length && lines[i].trim()) {
        if (/^(- |\d+\. )/.test(lines[i])) items.push(lines[i].replace(/^(- |\d+\. )/, ''));
        else items[items.length - 1] += ` ${lines[i].trim()}`;
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      html.push(`<${tag}>${items.map((it) => `<li>${inline(it)}</li>`).join('')}</${tag}>`);
    } else {
      const para = [lines[i++]];
      while (i < lines.length && lines[i].trim() && !/^(#{1,4} |\||!\[|- |\d+\. |<!--)/.test(lines[i]))
        para.push(lines[i++]);
      html.push(`<p>${inline(para.join(' '))}</p>`);
    }
  }
  return html.join('\n');
}

// ---- book ---------------------------------------------------------------------------------

const readme = read('README.md');
const [, version, date] = /\*\*Version ([\d.]+) · ([\d-]+)\*\*/.exec(readme) ?? [];
if (!version) throw new Error('docs/product/README.md has no "**Version x.y.z · yyyy-mm-dd**" line');

writeFileSync(path.join(dir, 'diagrams/srs-status.svg'), srsStatusChart(read('srs.md')));

const sources = chapters.map((file) => ({ file, md: read(file) }));
const contents = sources
  .map(({ file, md }) => {
    const title = /^# (.*)$/m.exec(md)[1];
    const subs = [...md.matchAll(/^## (.*)$/gm)].map((m) => m[1]);
    return `<li><a href="#${chapterId(file)}">${inline(title)}</a><span>${subs.map(inline).join(' · ')}</span></li>`;
  })
  .join('');
// Figures counted from the chapters, so the glance never restates them by hand.
function glance(byFile) {
  const rows = (md, from, to) => {
    const part = md.slice(md.indexOf(from), to ? md.indexOf(to) : undefined);
    return part
      .split('\n')
      .filter((l) => l.startsWith('| ') && !/^\|\s*(Branch|Level|-)/.test(l))
      .map(cells);
  };
  const caps = byFile['capabilities.md'];
  const landscape = rows(caps, '### Functional', '### Ecosystem');
  const tools = new Set(
    landscape
      .flatMap((r) => [r[1], r[2]])
      .flatMap((c) => c.replaceAll(/\([^()]{0,200}\)/g, '').split(','))
      .map((t) => t.trim())
      .filter((t) => t && t !== '—'),
  );
  const srs = byFile['srs.md'].split('\n').filter((l) => /^\|\s*[A-Z]{3}-\d+\s*\|/.test(l));
  const built = srs.filter((l) => /\|\s*Built/.test(l)).length;
  const objectives = (byFile['vision-strategy.md'].match(/^\| O\d /gm) ?? []).length;
  const releases = (byFile['plan.md'].match(/^## \d+\.\d+\.\d+/gm) ?? []).length;
  const tiles = [
    [objectives, 'objectives'],
    [landscape.length, 'QA/QE branches'],
    [tools.size, 'tools named, open source to commercial'],
    [`${built}/${srs.length}`, 'requirements built'],
    [releases, 'releases to 1.0.0'],
  ];
  return `<div class="glance">${tiles.map(([n, label]) => `<div><b>${n}</b><span>${label}</span></div>`).join('')}</div>`;
}
const history = readme
  .slice(readme.indexOf('## Version history'))
  .replace('## Version history', '# Version history');
// What changed in this version: the history row of the current version, shown before the chapters.
const changeRow = history
  .split('\n')
  .map(cells)
  .find((c) => c[0] === version);
if (!changeRow?.[2]) throw new Error(`docs/product/README.md has no history row for version ${version}`);
const previous = history
  .split('\n')
  .map(cells)
  .filter((c) => /^\d+\.\d+\.\d+$/.test(c[0] ?? '') && c[0] !== version)[0]?.[0];

const css = `
@page { size: A4; margin: 16mm 14mm 18mm 14mm; }
* { box-sizing: border-box; }
body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 9.6pt; line-height: 1.42; color: #0f172a; }
h1 { font-size: 21pt; color: #1e3a5f; border-bottom: 3px solid #0f766e; padding-bottom: 4pt; margin: 0 0 10pt; break-before: page; }
h2 { font-size: 13pt; color: #0f766e; margin: 14pt 0 5pt; break-after: avoid; }
h3 { font-size: 11pt; color: #1e3a5f; margin: 10pt 0 4pt; break-after: avoid; }
p, li { margin: 0 0 5pt; }
ul, ol { margin: 0 0 6pt; padding-left: 16pt; }
a { color: #0f766e; text-decoration: none; }
code { font-family: Menlo, Consolas, monospace; font-size: 8.4pt; background: #f1f5f9; padding: 0 2pt; border-radius: 2pt; }
table { width: 100%; border-collapse: collapse; margin: 4pt 0 9pt; font-size: 7.9pt; break-inside: auto; }
tr { break-inside: avoid; }
th { background: #1e3a5f; color: #fff; padding: 3pt 4pt; font-weight: 600; }
.id { white-space: nowrap; }
td { padding: 2.6pt 4pt; border-bottom: 0.6pt solid #e2e8f0; vertical-align: top; }
tbody tr:nth-child(even) td { background: #f8fafc; }
figure { margin: 6pt 0 10pt; text-align: center; break-inside: avoid; }
figure img { max-width: 100%; max-height: 120mm; }
.cover { height: 255mm; display: flex; flex-direction: column; justify-content: center; padding: 0 12mm;
  background: linear-gradient(160deg, #1e3a5f 0%, #0f766e 100%); color: #fff; margin: -2mm -2mm 0; border-radius: 4mm; }
.cover .t { font-size: 46pt; font-weight: 700; letter-spacing: 2pt; }
.cover .s { font-size: 18pt; margin-top: 4pt; opacity: .9; }
.cover .l { font-size: 12.5pt; margin-top: 28pt; max-width: 150mm; line-height: 1.5; }
.cover .v { font-size: 11pt; margin-top: 40pt; opacity: .85; }
.toc h1 { break-before: page; }
.glance { display: flex; gap: 6pt; margin: 0 0 16pt; }
.glance div { flex: 1; background: #f1f5f9; border-top: 3pt solid #0f766e; padding: 6pt 8pt; border-radius: 3pt; }
.glance b { display: block; font-size: 17pt; color: #1e3a5f; }
.glance span { font-size: 8.4pt; color: #475569; }
.changed { border-left: 3pt solid #b45309; background: #fff7ed; padding: 6pt 9pt; margin: 0 0 14pt; font-size: 9.4pt; }
.changed b { color: #b45309; }
.toc ol { list-style: none; padding: 0; }
.toc li { margin: 0 0 9pt; font-size: 12pt; }
.toc li span { display: block; font-size: 8.8pt; color: #64748b; margin-top: 2pt; }
`;

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Keystone product book ${version}</title><style>${css}</style></head><body>
<section class="cover">
  <div class="t">KEYSTONE</div>
  <div class="s">Product book</div>
  <div class="l">One brain, many tentacles: the owner's quality-engineering IP that gives every client a bespoke, client-owned framework working with every recognised QA/QE tool — and takes responsibility for assuring quality.</div>
  <div class="v">Version ${version} · ${date} · Confidential — owner's intellectual property</div>
</section>
<section class="toc"><h1 id="contents">Contents</h1>${glance(Object.fromEntries(sources.map(({ file, md }) => [file, md])))}<div class="changed"><b>What changed in ${version}</b>${previous ? ` (since ${previous})` : ''}: ${inline(changeRow[2])}</div><ol>${contents}<li><a href="#ch-history">Version history</a></li></ol></section>
${sources.map(({ file, md }) => markdown(md, file)).join('\n')}
${markdown(history, 'history.md')}
</body></html>`;

// ---- quality of the book itself ------------------------------------------------------------

/** Defects a reader would see: leaked markup or placeholders, missing chapters or diagrams. */
function validate(page) {
  const problems = [];
  const text = page.replaceAll(/<style>[\s\S]*?<\/style>/g, '').replaceAll(/src="data:[^"]*"/g, '');
  if (/&lt;!--|<!--/.test(text)) problems.push('an HTML comment or generator marker is visible');
  if (/\{\{|\}\}/.test(text)) problems.push('a {{placeholder}} is unfilled');
  if (/&lt;\/?[a-z]+[ >]/i.test(text)) problems.push('raw HTML tags are visible as text');
  if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(text)) problems.push('a value is undefined or NaN');
  for (const file of chapters)
    if (!page.includes(`id="${chapterId(file)}"`)) problems.push(`chapter ${file} is missing`);
  const images = sources.reduce((n, { md }) => n + (md.match(/^!\[[^\]]*\]\([^)]+\)\s*$/gm) ?? []).length, 0);
  const figures = (page.match(/<figure>/g) ?? []).length;
  if (figures !== images) problems.push(`${images} diagrams referenced, ${figures} rendered`);
  return problems;
}

const problems = validate(html);
const fingerprint = createHash('sha256').update(html).digest('hex');
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { versions: [] };
const published = index.versions.find((v) => v.version === version);
if (published?.sha256 && published.sha256 !== fingerprint)
  problems.push(
    `the content differs from published version ${version}: add a new version and its history row in docs/product/README.md`,
  );
if (checkOnly && !published)
  problems.push(`version ${version} is not rendered yet: run npm run product:book`);
if (problems.length) {
  console.error(`product book ${version}:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
if (checkOnly) {
  console.log(`product book ${version}: valid and published`);
  process.exit(0);
}

// The current book carries its version in its name; the previous current file gives way to it
// (every version stays in versions/).
const out = path.join(dir, `keystone-product-book-v${version}.pdf`);
for (const f of readdirSync(dir))
  if (/^keystone-product-book.*\.pdf$/.test(f) && f !== path.basename(out)) rmSync(path.join(dir, f));

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({
    path: out,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: `<div style="font-size:7.5pt;color:#64748b;width:100%;padding:0 14mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif"><span>Keystone product book · v${version} · ${date}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  });
} finally {
  await browser.close();
}
// Archive: a version is written once and never rewritten.
mkdirSync(versionsDir, { recursive: true });
const archived = path.join(versionsDir, `keystone-product-book-v${version}.pdf`);
if (!published) {
  copyFileSync(out, archived);
  index.versions.unshift({ version, date, change: changeRow[2], sha256: fingerprint });
  writeFileSync(indexFile, `${JSON.stringify(index, null, 2)}\n`);
}
console.log(`${path.relative(root, out)} (v${version}); archived ${path.relative(root, archived)}`);
