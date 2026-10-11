/**
 * Versioned PDF documents (product book, sales brochure): every published version is archived and
 * never rewritten; versions/index.json fingerprints each one; content that changes under the same
 * number fails until the document's README gains a new version and its history row. The current
 * file carries its version in its name. Every render is checked for defects a reader would see.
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
import { chromium } from '@playwright/test';

const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

/** Version, date and change from a README with "**Version x.y.z · yyyy-mm-dd**" and a history table. */
export function readVersioning(readme, where) {
  const [, version, date] = /\*\*Version ([\d.]{5,20}) · ([\d-]{10})\*\*/.exec(readme) ?? [];
  if (!version) throw new Error(`${where} has no "**Version x.y.z · yyyy-mm-dd**" line`);
  const rows = readme
    .slice(readme.indexOf('## Version history'))
    .split('\n')
    .map(cells)
    .filter((c) => /^\d+\.\d+\.\d+$/.test(c[0] ?? ''));
  const current = rows.find((c) => c[0] === version);
  if (!current?.[2]) throw new Error(`${where} has no history row for version ${version}`);
  const previous = rows.find((c) => c[0] !== version)?.[0];
  return { version, date, change: current[2], previous };
}

/** Defects a reader would see in any rendered page. */
export function visibleDefects(html) {
  const problems = [];
  const text = html.replaceAll(/<style>[\s\S]*?<\/style>/g, '').replaceAll(/src="data:[^"]*"/g, '');
  if (/&lt;!--|<!--/.test(text)) problems.push('an HTML comment or generator marker is visible');
  if (/\{\{|\}\}/.test(text)) problems.push('a {{placeholder}} is unfilled');
  if (/&lt;\/?[a-z]+[ >]/i.test(text)) problems.push('raw HTML tags are visible as text');
  if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(text)) problems.push('a value is undefined or NaN');
  return problems;
}

/**
 * Validates, then (unless checkOnly) renders <dir>/<base>-v<version>.pdf and archives it in
 * <dir>/versions/. Exits the process on problems, like the other gates.
 */
export async function publishPdf({ root, dir, base, label, html, problems, versioning, checkOnly, readme }) {
  const { version, date, change } = versioning;
  const versionsDir = path.join(dir, 'versions');
  const indexFile = path.join(versionsDir, 'index.json');
  const fingerprint = createHash('sha256').update(html).digest('hex');
  const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { versions: [] };
  const published = index.versions.find((v) => v.version === version);
  const all = [...problems];
  if (published?.sha256 && published.sha256 !== fingerprint)
    all.push(
      `the content differs from published version ${version}: add a new version and its history row in ${readme}`,
    );
  if (checkOnly && !published) all.push(`version ${version} is not rendered yet`);
  if (all.length) {
    console.error(`${label} ${version}:\n- ${all.join('\n- ')}`);
    process.exit(1);
  }
  if (checkOnly) {
    console.log(`${label} ${version}: valid and published`);
    return;
  }
  const out = path.join(dir, `${base}-v${version}.pdf`);
  for (const f of readdirSync(dir))
    if (f.startsWith(`${base}`) && f.endsWith('.pdf') && f !== path.basename(out)) rmSync(path.join(dir, f));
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
      footerTemplate: `<div style="font-size:7.5pt;color:#64748b;width:100%;padding:0 14mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif"><span>${label} · v${version} · ${date}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    });
  } finally {
    await browser.close();
  }
  mkdirSync(versionsDir, { recursive: true });
  const archived = path.join(versionsDir, `${base}-v${version}.pdf`);
  if (!published) {
    copyFileSync(out, archived);
    index.versions.unshift({ version, date, change, sha256: fingerprint });
    writeFileSync(indexFile, `${JSON.stringify(index, null, 2)}\n`);
  }
  console.log(`${path.relative(root, out)} (v${version}); archived ${path.relative(root, archived)}`);
}
