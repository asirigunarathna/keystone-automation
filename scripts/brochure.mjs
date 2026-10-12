/**
 * The client-facing sales brochure (docs/marketing): docs/marketing/brochure.md laid out as a
 * designed, versioned PDF.
 *
 *   npm run brochure                     render docs/marketing/keystone-brochure-v<version>.pdf, archive it
 *   node scripts/brochure.mjs --check    validate only (npm run verify)
 *
 * Claims stay true: counts come from catalogue/landscape.json at render time (rounded down), the
 * editions table from the product portfolio; the text has no prices, testimonials or unmeasured
 * savings. Versioning and checks: scripts/lib/publish.mjs.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { publishPdf, readVersioning, visibleDefects } from './lib/publish.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'docs/marketing');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const inline = (s) => esc(s).replaceAll(/\*\*([^*]{1,200})\*\*/g, '<strong>$1</strong>');

const readme = read('docs/marketing/README.md');
const versioning = readVersioning(readme, 'docs/marketing/README.md');
const field = (name) => new RegExp(`^${name}: ([^\\n]{1,200})$`, 'm').exec(readme)?.[1] ?? '';
const contact = field('Contact');
const reach = [
  ['WhatsApp', field('WhatsApp'), (v) => `https://wa.me/${v.replaceAll(/[^\d]/g, '')}`],
  ['Email', field('Email'), (v) => `mailto:${v}`],
  ['LinkedIn', field('LinkedIn'), (v) => `https://${v}`],
].filter(([, value]) => value);

// ---- source: sections (##) with optional cards (###), paragraphs and lists ------------------

const sections = new Map();
let section;
let card;
for (const raw of read('docs/marketing/brochure.md').split('\n')) {
  const line = raw.trim();
  if (line.startsWith('## ')) {
    section = { title: line.slice(3), blocks: [], cards: [] };
    sections.set(section.title, section);
    card = undefined;
  } else if (line.startsWith('### ')) {
    card = { title: line.slice(4), text: [] };
    section.cards.push(card);
  } else if (line && section) {
    if (card) card.text.push(line);
    else section.blocks.push(line);
  }
}
const need = (title) => {
  const s = sections.get(title);
  if (!s) throw new Error(`docs/marketing/brochure.md has no section "${title}"`);
  return s;
};
const blocks = (lines) => {
  const out = [];
  let list;
  for (const l of lines) {
    const item = /^(-|\d+\.) (.{1,2000})$/.exec(l);
    if (item) {
      const tag = item[1] === '-' ? 'ul' : 'ol';
      if (!list || list.tag !== tag) out.push((list = { tag, items: [] }));
      list.items.push(item[2]);
    } else {
      list = undefined;
      out.push({ p: l });
    }
  }
  return out
    .map((b) =>
      b.p
        ? `<p>${inline(b.p)}</p>`
        : `<${b.tag}>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${b.tag}>`,
    )
    .join('');
};
const cards = (s, cls) =>
  `<div class="${cls}">${s.cards.map((c) => `<div class="card"><h3>${esc(c.title)}</h3>${blocks(c.text)}</div>`).join('')}</div>`;
const figure = (file, alt) =>
  `<figure><img alt="${esc(alt)}" src="data:image/svg+xml;base64,${readFileSync(path.join(root, file)).toString('base64')}"></figure>`;

// ---- facts from the catalogue, rounded down so a claim is never above reality -------------

const landscape = JSON.parse(read('catalogue/landscape.json'));
const tools = landscape.branches.flatMap((b) => b.tools).length;
const branches = landscape.branches.length;
const freeEverywhere = landscape.branches.every((b) => b.tools.some((t) => t.licence !== 'commercial'));
const floor = (n, step) => `${Math.floor(n / step) * step}+`;

const portfolio = read('docs/product/portfolio.md');
const editions = portfolio
  .slice(portfolio.indexOf('## Editions'))
  .split('\n')
  .filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l))
  .map((l) =>
    l
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim()),
  );

// Only what a client can buy today goes in the matrix; the rest is listed with its release.
const available = editions.slice(1).filter((r) => r.at(-1) === '✓');
const coming = editions.slice(1).filter((r) => r.at(-1) !== '✓');

// ---- page -----------------------------------------------------------------------------------

const css = `
@page { size: A4; margin: 14mm 13mm 16mm 13mm; }
* { box-sizing: border-box; }
body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #0f172a; font-size: 10.5pt; line-height: 1.45; margin: 0; }
section.page { break-before: page; }
.cover { height: 262mm; border-radius: 5mm; padding: 22mm 16mm; color: #fff; display: flex; flex-direction: column; justify-content: space-between;
  background: radial-gradient(circle at 85% 15%, #14b8a6 0, transparent 40%), linear-gradient(155deg, #0b2545 0%, #1e3a5f 45%, #0f766e 100%); }
.brand { font-size: 13pt; letter-spacing: 6pt; opacity: .85; }
.cover h1 { font-size: 34pt; line-height: 1.12; margin: 0 0 8mm; max-width: 165mm; }
.cover .lead { font-size: 13pt; max-width: 150mm; opacity: .92; }
.chips { display: flex; gap: 3mm; flex-wrap: wrap; margin-top: 8mm; }
.chips span { border: 1px solid rgba(255,255,255,.5); border-radius: 20mm; padding: 2mm 5mm; font-size: 10pt; }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.stats div { background: rgba(255,255,255,.1); border-radius: 3mm; padding: 4mm; }
.stats b { display: block; font-size: 22pt; }
.cta { background: #f59e0b; color: #0b2545; border-radius: 3mm; padding: 4mm 6mm; font-weight: 700; display: inline-block; }
h2 { font-size: 20pt; color: #1e3a5f; margin: 0 0 4mm; border-bottom: 2.5pt solid #0f766e; padding-bottom: 2mm; }
h3 { font-size: 12pt; color: #0f766e; margin: 0 0 1.5mm; }
p { margin: 0 0 2.5mm; } ul, ol { margin: 0 0 3mm; padding-left: 6mm; } li { margin-bottom: 1.5mm; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin: 3mm 0 6mm; }
.grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4mm; margin: 3mm 0 6mm; }
.card { background: #f1f5f9; border-top: 3pt solid #0f766e; border-radius: 2mm; padding: 4mm; break-inside: avoid; }
.problem li strong { color: #b45309; }
figure { margin: 3mm 0 5mm; text-align: center; break-inside: avoid; } figure img { max-width: 100%; max-height: 105mm; }
.proof { background: #0b2545; color: #fff; border-radius: 3mm; padding: 6mm; margin-bottom: 6mm; }
.proof strong { color: #fbbf24; } .proof h2 { color: #fff; border-color: #14b8a6; }
table { width: 100%; border-collapse: collapse; font-size: 9pt; margin: 2mm 0 6mm; }
th { background: #1e3a5f; color: #fff; padding: 2mm; text-align: left; } td { padding: 1.6mm 2mm; border-bottom: .6pt solid #e2e8f0; }
td:not(:first-child), th:not(:first-child) { text-align: center; }
.steps ol { counter-reset: s; list-style: none; padding: 0; } .steps li { background: #ecfdf5; border-left: 3pt solid #0f766e; padding: 3mm 4mm; border-radius: 2mm; margin-bottom: 3mm; }
.contact { margin-top: 6mm; font-size: 12pt; } .contact div { font-size: 10.5pt; margin-top: 1.5mm; } .contact a { color: #0f766e; text-decoration: none; }
`;

const problem = need('The problem');
const offer = need('What you get');
const box = need('Rigour inside the box. Reach outside it.');
const why = need('Why Keystone');
const proof = need('Proven before you see it');
const start = need('Start here');

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Keystone</title><style>${css}</style></head><body>
<section class="cover">
  <div class="brand">KEYSTONE</div>
  <div>
    <h1>Quality engineering that works with the tools you already have.</h1>
    <div class="lead">Your own test framework, generated for your products and run in your house, with a QA brain built from two decades of hands-on practice — and the evidence behind every release decision.</div>
    <div class="chips"><span>Keep your tools</span><span>Evidence for every claim</span><span>Your data stays with you</span><span>Open source first</span></div>
  </div>
  <div>
    <div class="stats">
      <div><b>${floor(tools, 50)}</b>QA/QE tools supported as peers, open source to commercial</div>
      <div><b>${floor(branches, 5)}</b>QA/QE branches, functional to non-functional, data, BI and AI</div>
      <div><b>${freeEverywhere ? 'Every' : 'Most'}</b>branch with an open-source or free option</div>
    </div>
    <p style="margin-top:8mm"><span class="cta">Start with a Keystone Assessment</span></p>
  </div>
</section>
<section class="page">
  <h2>${esc(problem.title)}</h2><div class="problem">${blocks(problem.blocks)}</div>
  <h2>${esc(offer.title)}</h2>${cards(offer, 'grid2')}
  ${figure('docs/product/diagrams/journey.svg', 'How a client moves from assessment to assured quality')}
</section>
<section class="page">
  <h2>${esc(box.title)}</h2>${cards(box, 'grid2')}
  ${figure('docs/product/diagrams/octopus.svg', 'One QA brain, every QA/QE branch and tool')}
</section>
<section class="page">
  <h2>${esc(why.title)}</h2>${cards(why, 'grid3')}
  <div class="proof"><h2>${esc(proof.title)}</h2>${blocks(proof.blocks)}</div>
</section>
<section class="page">
  <h2>Editions</h2>
  <table><thead><tr>${editions[0]
    .slice(0, -1)
    .map((c) => `<th>${inline(c)}</th>`)
    .join('')}</tr></thead><tbody>${available
    .map(
      (r) =>
        `<tr>${r
          .slice(0, -1)
          .map((c) => `<td>${inline(c)}</td>`)
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>
  <h3>Coming next</h3><ul>${coming.map((r) => `<li>${inline(r[0])} — release ${esc(r.at(-1))}</li>`).join('')}</ul>
</section>
<section class="page">
  <h2>${esc(start.title)}</h2><div class="steps">${blocks(start.blocks)}</div>
  ${contact ? `<div class="contact"><strong>${esc(contact)}</strong> · Keystone${reach.map(([label, value, href]) => `<div>${esc(label)}: <a href="${esc(href(value))}">${esc(value)}</a></div>`).join('')}</div>` : ''}
</section>
</body></html>`;

const problems = visibleDefects(html);
if ((html.match(/<figure>/g) ?? []).length !== 2) problems.push('a diagram is missing');
if (!editions.length || editions[0].length < 4)
  problems.push('the editions table could not be read from the portfolio');
if (!contact) problems.push('docs/marketing/README.md has no "Contact:" line');

await publishPdf({
  root,
  dir,
  base: 'keystone-brochure',
  label: 'Keystone',
  html,
  problems,
  versioning,
  checkOnly: process.argv.includes('--check'),
  readme: 'docs/marketing/README.md',
});
