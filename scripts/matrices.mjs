/**
 * The Keystone matrices (#548): three glance views, generated from the catalogues and the plan,
 * published as one versioned PDF (docs/matrices).
 *
 *   1. Rule engine vs standards — which standards the rules enforce, which only guide, which are
 *      planned (card, release) and which are not planned yet.
 *   2. Adopter stacks across the SDLC — per integration category (CI, trackers, secrets, …), the
 *      open-source, free and commercial options: built or planned in which release.
 *   3. Capabilities vs tools — per QA/QE capability, its open-source, free and commercial tools
 *      with parity level (ADR 0019), what is in, what is planned in which release.
 *
 * Each ends with what has to be added to the plan. Releases come from docs/roadmap.md
 * (npm run roadmap); nothing is typed by hand.
 *
 *   npm run matrices                     render docs/matrices/keystone-matrices-v<version>.pdf, archive it
 *   node scripts/matrices.mjs --check    validate only (npm run verify)
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { LICENCES, licenceOf, matrices, readPlan } from './lib/matrices-data.mjs';
import { publishPdf, readVersioning, visibleDefects } from './lib/publish.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'docs/matrices');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const readme = read('docs/matrices/README.md');
const versioning = readVersioning(readme, 'docs/matrices/README.md');

// ---- data (scripts/lib/matrices-data.mjs) ---------------------------------------------------

// The render snapshots the plan (docs/matrices/plan.json) so --check and CI, which have no
// roadmap, judge the same content the PDF was made from.
const checkOnly = process.argv.includes('--check');
const plan = readPlan(root, { fromSnapshot: checkOnly, writeSnapshot: !checkOnly });
const { rules, standards, integrations, capabilities, toPlan, planned } = matrices(root, plan);

// ---- page ---------------------------------------------------------------------------------

const badge = (status) => `<span class="b ${status.replaceAll(' ', '-')}">${esc(status)}</span>`;
const tool = (t) => {
  const mark = t.status === 'built' ? '●' : t.level && t.level !== 'P0' ? '◐' : '○';
  return `<span class="t">${mark} ${esc(t.name)}${t.level ? ` <i>${esc(t.level)}</i>` : ''}</span>`;
};
const option = (o) =>
  `<span class="t">${o.status === 'built' ? '●' : '○'} ${esc(o.tool)}${o.status === 'built' ? '' : ` <i>${esc(planned(o.card ?? ''))}</i>`}</span>`;
const count = (list, s) => list.filter((x) => x.status === s).length;

const css = `
@page { size: A4 landscape; margin: 11mm 10mm 14mm 10mm; }
* { box-sizing: border-box; }
body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #0f172a; font-size: 8.4pt; line-height: 1.35; margin: 0; }
section { break-before: page; } section:first-child { break-before: auto; }
h1 { font-size: 22pt; color: #1e3a5f; margin: 0 0 2mm; } h2 { font-size: 15pt; color: #1e3a5f; margin: 0 0 1.5mm; border-bottom: 2pt solid #0f766e; padding-bottom: 1mm; }
h3 { font-size: 10.5pt; color: #0f766e; margin: 4mm 0 1mm; } p { margin: 0 0 2mm; }
.lead { font-size: 10.5pt; max-width: 240mm; }
.kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin: 5mm 0; }
.kpis div { background: #f1f5f9; border-top: 3pt solid #0f766e; border-radius: 2mm; padding: 4mm; }
.kpis b { font-size: 11pt; color: #1e3a5f; display: block; margin-bottom: 1mm; }
table { width: 100%; border-collapse: collapse; margin: 1mm 0 3mm; }
th { background: #1e3a5f; color: #fff; padding: 1.4mm 1.6mm; text-align: left; font-size: 8pt; }
td { padding: 1.2mm 1.6mm; border-bottom: .5pt solid #e2e8f0; vertical-align: top; }
tr { break-inside: avoid; } tr.group td { background: #e2e8f0; font-weight: 700; color: #1e3a5f; }
.t { display: inline-block; margin: 0 2.5mm .6mm 0; white-space: nowrap; } .t i { color: #64748b; font-style: normal; font-size: 7pt; }
.b { border-radius: 3mm; padding: .3mm 2mm; font-size: 7.4pt; font-weight: 700; white-space: nowrap; }
.enforced, .in { background: #dcfce7; color: #166534; } .guided { background: #e0f2fe; color: #075985; }
.planned { background: #fef3c7; color: #92400e; } .not-planned, .needs-a-card { background: #fee2e2; color: #991b1b; }
.legend { color: #475569; font-size: 7.8pt; margin-bottom: 2mm; } .ids { color: #475569; font-size: 7.4pt; }
ul { margin: 0; padding-left: 5mm; } li { margin-bottom: 1mm; }
`;

const grouped = (rows, key, render) => {
  let current;
  return rows
    .map((r) => {
      const head =
        r[key] !== current ? `<tr class="group"><td colspan="9">${esc((current = r[key]))}</td></tr>` : '';
      return head + render(r);
    })
    .join('');
};

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Keystone matrices</title><style>${css}</style></head><body>
<section>
  <h1>Keystone matrices</h1>
  <p class="lead">Three views at a glance: what Keystone's rule engine enforces against the recognised standards; which stacks an adopter can bring to each stage of the delivery life cycle, open source to commercial; and, for every QA/QE capability, the tools it works with today and the release that brings the rest. Generated from the catalogues and the live plan — nothing here is typed by hand.</p>
  <div class="kpis">
    <div><b>1 · Rule engine vs standards</b>${standards.length} standards: ${count(standards, 'enforced')} enforced by ${rules.length} rules, ${count(standards, 'guided')} guided, ${count(standards, 'planned')} planned, ${count(standards, 'not planned')} not planned.</div>
    <div><b>2 · Adopter stacks across the SDLC</b>${integrations.length} categories, ${integrations.reduce((n, c) => n + c.options.length, 0)} options: ${integrations.reduce((n, c) => n + c.built.length, 0)} built, the rest planned with their release; ${integrations.filter((c) => c.freeBuilt).length} categories already have a built open-source or free option.</div>
    <div><b>3 · Capabilities vs tools</b>${capabilities.length} capabilities, ${capabilities.reduce((n, c) => n + c.tools.length, 0)} tools: ${count(capabilities, 'in')} in, ${count(capabilities, 'planned')} planned, ${count(capabilities, 'needs a card')} without a card; ${capabilities.filter((c) => c.free).length} with an open-source or free tool.</div>
  </div>
  <h3>To add to the plan</h3>
  ${toPlan.length ? `<ul>${toPlan.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p>Nothing: every standard, stack category and capability has rules, a built option or a card with its release.</p>'}
  <h3>Reading the matrices</h3>
  <p class="legend">Status: ${badge('enforced')} a rule is checked by lint, check, gate or scaffold · ${badge('guided')} rules exist, enforced by review or documentation · ${badge('in')} available today · ${badge('planned')} on the plan, release shown · ${badge('not planned')} / ${badge('needs a card')} a gap to plan. Tools: ● built · ◐ partly reached · ○ recognised, not built yet; parity level P0 catalogued, P1 imported, P2 native, P3 engine, P4 generated (ADR 0019). A release in brackets comes from the card's milestone.</p>
</section>
<section>
  <h2>1 · Rule engine vs standards</h2>
  <p class="legend">Rules cite their sources; a standard counts as enforced when at least one of its rules is checked automatically.</p>
  <table><thead><tr><th style="width:27%">Standard</th><th style="width:9%">Status</th><th style="width:7%">Rules</th><th style="width:7%">Automated</th><th>Rule ids / plan</th></tr></thead><tbody>
  ${grouped(standards, 'group', (s) => `<tr><td>${esc(s.name)}${s.note ? ` <span class="ids">(${esc(s.note)})</span>` : ''}</td><td>${badge(s.status)}</td><td>${s.matched.length}</td><td>${s.automated.length}</td><td class="ids">${s.matched.length ? esc(s.matched.map((r) => r.id).join(', ')) : s.card ? esc(`planned: ${planned(s.card)}`) : '—'}</td></tr>`)}
  </tbody></table>
</section>
<section>
  <h2>2 · Adopter stacks across the SDLC</h2>
  <p class="legend">What an adopting team already runs, by integration category: Keystone plugs into it through an adapter rather than replacing it.</p>
  <table><thead><tr><th style="width:15%">Category</th>${LICENCES.map(([k, n]) => `<th style="width:${k === 'free-tier' ? 20 : 32.5}%">${n}</th>`).join('')}</tr></thead><tbody>
  ${integrations
    .map(
      (c) =>
        `<tr><td><b>${esc(c.name)}</b>${c.pending ? `<br><span class="ids">${esc(planned(c.pending.card))}</span>` : ''}</td>${LICENCES.map(
          ([k]) =>
            `<td>${
              c.options
                .filter((o) => licenceOf(o.licence) === k)
                .map(option)
                .join('') || '<span class="ids">—</span>'
            }</td>`,
        ).join('')}</tr>`,
    )
    .join('')}
  </tbody></table>
</section>
<section>
  <h2>3 · Capabilities vs open-source, free and commercial tools</h2>
  <p class="legend">Every recognised tool is a peer (ADR 0019): the client keeps the tool, Keystone reaches it at the parity level shown.</p>
  <table><thead><tr><th style="width:13%">Capability</th><th style="width:8%">Status</th><th style="width:9%">Next release</th>${LICENCES.map(([k, n]) => `<th style="width:${k === 'free-tier' ? 12 : 29}%">${n}</th>`).join('')}</tr></thead><tbody>
  ${grouped(
    capabilities,
    'groupName',
    (c) =>
      `<tr><td><b>${esc(c.name)}</b></td><td>${badge(c.status)}</td><td class="ids">${c.open.length ? esc(c.open.map((o) => `${o.release} (${o.card})`).join(', ')) : '—'}</td>${LICENCES.map(
        ([k]) =>
          `<td>${
            c.tools
              .filter((t) => licenceOf(t.licence) === k)
              .map(tool)
              .join('') || '<span class="ids">—</span>'
          }</td>`,
      ).join('')}</tr>`,
  )}
  </tbody></table>
</section>
</body></html>`;

const problems = visibleDefects(html);
if (!plan.size) problems.push('no plan: run npm run roadmap, then npm run matrices');
if (!standards.length || !integrations.length || !capabilities.length) problems.push('a matrix is empty');

await publishPdf({
  root,
  dir,
  base: 'keystone-matrices',
  label: 'Keystone matrices',
  html,
  problems,
  versioning,
  checkOnly,
  readme: 'docs/matrices/README.md',
});
