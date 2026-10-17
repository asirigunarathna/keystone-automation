/**
 * Knowledge and practice intake (#531): a web page, a file, a YouTube talk or an exported chat or
 * agent session becomes a recorded source and a proposal the owner reviews. Deterministic (ADR
 * 0011): captured text is lexically matched against the tool and KPI catalogues and the QA/QE
 * lexicon. Matches are search aids, not claim review or owner dispositions. No model is called.
 *
 *   npm run knowledge -- add <url|file> [--kind web|video|file|chat] [--title "…"]
 *   npm run knowledge -- list
 *
 * Writes knowledge/sources/<date>-<slug>.json and knowledge/proposals/<date>-<slug>.md.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const [command, target] = argv.filter((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
const dir = path.resolve(opt('dir') ?? path.join(root, 'knowledge'));
const MAX_EXCERPTS = 12;
const EXCERPT = 240;

// ---- text capture -------------------------------------------------------------------------

const ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};
const decode = (s) =>
  s
    .replaceAll(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(Number(n)))
    .replaceAll(/&[a-z#0-9]{2,8};/gi, (e) => ENTITIES[e.toLowerCase()] ?? ' ');

/** Removes whole elements (script, style …) by scanning, never by backtracking regexes. */
function dropElements(html, tags) {
  let out = html;
  for (const tag of tags) {
    let lower = out.toLowerCase();
    let start = lower.indexOf(`<${tag}`);
    while (start >= 0) {
      const end = lower.indexOf(`</${tag}>`, start);
      out = end < 0 ? out.slice(0, start) : out.slice(0, start) + out.slice(end + tag.length + 3);
      lower = out.toLowerCase();
      start = lower.indexOf(`<${tag}`);
    }
  }
  return out;
}

const htmlText = (html) =>
  decode(
    dropElements(html, ['script', 'style', 'noscript', 'svg', 'nav', 'footer'])
      .replaceAll(/<\/(p|div|li|h[1-6]|tr|br)\s{0,4}>|<br\s{0,4}\/?>/gi, '.\n')
      .replaceAll(/<[^<>]{0,2000}>/g, ' '),
  )
    .replaceAll(/[ \t]{1,200}/g, ' ')
    .replaceAll(/\n\s{0,200}/g, '\n')
    .trim();

const titleOf = (html) => decode(/<title[^<>]{0,200}>([^<]{1,300})<\/title>/i.exec(html)?.[1] ?? '').trim();

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 (Keystone knowledge intake)', accept: 'text/html,*/*' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

/** A YouTube talk: the published caption track (the transcript), never the video itself. */
async function videoText(url) {
  const page = await fetchText(url);
  const track = /"captionTracks":\[\{"baseUrl":"([^"]{1,2000})"/.exec(page)?.[1];
  if (!track) return { title: titleOf(page), text: '', note: 'no published captions' };
  const xml = await fetchText(new URL(track.replaceAll('\\u0026', '&'), url).href);
  return { title: titleOf(page), text: htmlText(xml.replaceAll('</text>', '.</text>')) };
}

/** Exported chat or agent sessions: every text value of the conversation. */
function chatText(raw) {
  const parts = [];
  const walk = (v, key) => {
    if (typeof v === 'string') {
      if (['text', 'content', 'value', 'message', 'body'].includes(key)) parts.push(v);
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(JSON.parse(raw), '');
  return parts.join('\n');
}

async function capture(source, kind) {
  const isUrl = /^https?:\/\//.test(source);
  const video =
    kind === 'video' || (isUrl && /(^|\.)(youtube\.com|youtu\.be)$/.test(new URL(source).hostname));
  if (video) return { kind: 'video', ...(await videoText(source)) };
  if (isUrl) {
    const html = await fetchText(source);
    return { kind: 'web', title: titleOf(html), text: htmlText(html) };
  }
  const file = path.resolve(source);
  const raw = readFileSync(file, 'utf8');
  const ext = path.extname(file).toLowerCase();
  if (kind === 'chat' || ext === '.json')
    return { kind: 'chat', title: path.basename(file), text: chatText(raw) };
  if (['.html', '.htm'].includes(ext))
    return { kind: 'file', title: titleOf(raw) || path.basename(file), text: htmlText(raw) };
  if (['.md', '.txt', '.vtt', '.srt'].includes(ext))
    return { kind: 'file', title: path.basename(file), text: raw };
  throw new Error(`${ext} files: export the text first (Markdown, text, HTML, captions or chat JSON)`);
}

// ---- matching -------------------------------------------------------------------------------

const escapeRe = (s) => s.replaceAll(/[.*+?^${}()|[\]\\/-]/g, (c) => `\\${c}`);
const count = (text, term, flags) =>
  (text.match(new RegExp(`(?<![A-Za-z0-9])${escapeRe(term)}(?![A-Za-z0-9])`, flags)) ?? []).length;

function vocabulary() {
  const landscape = JSON.parse(readFileSync(path.join(root, 'catalogue/landscape.json'), 'utf8'));
  const tools = landscape.branches.flatMap((b) =>
    b.tools.flatMap((t) =>
      t.name
        .replaceAll(/\([^()]{0,100}\)/g, '')
        .split('/')
        .map((n) => n.trim())
        .filter((n) => n.length >= 2)
        .map((name) => ({ name, branch: b.name })),
    ),
  );
  const { kpis } = JSON.parse(readFileSync(path.join(root, 'catalogue/kpis.json'), 'utf8'));
  const lexicon = JSON.parse(readFileSync(path.join(root, 'knowledge/lexicon.json'), 'utf8'));
  const product = readdirSync(path.join(root, 'skills/keystone-product/references'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => readFileSync(path.join(root, 'skills/keystone-product/references', f), 'utf8'))
    .join('\n')
    .toLowerCase();
  return { tools, kpis: kpis.map((k) => k.name), lexicon, product };
}

/** Generic words that do not make a term new on their own: "accessibility testing" is covered by "accessibility". */
const GENERIC = /\s(testing|tests?|analysis|management|engineering)$/i;
function inProductSet(term, vocab) {
  const forms = [term, term.replace(GENERIC, ''), ...(vocab.lexicon.aliases?.[term] ?? [])];
  return forms.some(
    (f) =>
      f.length > 2 &&
      count(vocab.product, f.toLowerCase(), 'g') + count(vocab.product, `${f.toLowerCase()}s`, 'g') > 0,
  );
}

function analyse(text, vocab) {
  const tools = vocab.tools
    .map((t) => ({ ...t, count: count(text, t.name, 'g') }))
    .filter((t) => t.count)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'en'));
  const kpis = vocab.kpis.map((name) => ({ name, count: count(text, name, 'gi') })).filter((k) => k.count);
  const terms = Object.entries(vocab.lexicon)
    .filter(([key]) => !key.startsWith('$') && key !== 'aliases')
    .flatMap(([category, list]) =>
      list.map((term) => ({
        term,
        category,
        count: count(text, term, 'gi'),
        inProductSet: inProductSet(term, vocab),
      })),
    )
    .filter((t) => t.count)
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term, 'en'));
  const fresh = terms.filter((t) => !t.inProductSet);
  // Sentences, one line at a time, without Markdown heading marks.
  const sentences = text
    .split(/(?<=[.!?])\s|\n/)
    .map((x) => x.replace(/^#{1,6}\s/, '').trim())
    .filter(Boolean);
  const excerpts = [];
  for (const t of fresh) {
    // A full sentence (six words or more) that uses the term, not a bare heading.
    const hit = sentences.find(
      (s) =>
        count(s, t.term, 'gi') &&
        s.trim().split(/\s+/).length >= 6 &&
        !excerpts.some((e) => e.text === s.trim()),
    );
    if (hit) excerpts.push({ term: t.term, text: hit.trim().slice(0, EXCERPT) });
    if (excerpts.length >= MAX_EXCERPTS) break;
  }
  return { tools, kpis, terms, excerpts };
}

// ---- commands -------------------------------------------------------------------------------

const slugOf = (s) =>
  s
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replaceAll(/^-|-$/g, '');

function proposal(source, result) {
  if (source.captureStatus === 'failed') {
    return [
      `# Knowledge intake failed: ${source.title || source.source}`,
      '',
      `Source: ${source.source} (${source.kind}, attempted ${source.capturedAt.slice(0, 10)})`,
      `Owner disposition: ${source.disposition}`,
      '',
      `Capture error: ${source.error}`,
      '',
      'No analysis was run. This is not a finding that the source contains no new knowledge.',
      'Review the error, choose another supported source format, or retry after the source is available.',
      '',
    ].join('\n');
  }
  const fresh = result.terms.filter((t) => !t.inProductSet);
  return [
    `# Knowledge proposal: ${source.title || source.source}`,
    '',
    `Source: ${source.source} (${source.kind}, captured ${source.capturedAt.slice(0, 10)}, sha256 ${source.sha256.slice(0, 12)})`,
    `Owner disposition: ${source.disposition}`,
    '',
    '## Candidate terms not matched in the product set',
    '',
    fresh.length
      ? fresh
          .map(
            (t) =>
              `- **${t.term}** (${t.category}, ${t.count}×) — destination unassigned; review the cited context and compare with rules, best practices, skills, catalogue, and product direction`,
          )
          .join('\n')
      : '- No lexicon terms were found outside the product references. This does not establish completeness, novelty, or approval.',
    '',
    '## Evidence (short excerpts)',
    '',
    result.excerpts.length ? result.excerpts.map((e) => `- ${e.term}: "${e.text}"`).join('\n') : '- —',
    '',
    '## Lexical matches for review (not dispositions)',
    '',
    `- Tools: ${result.tools.map((t) => `${t.name} (${t.branch})`).join(', ') || '—'}`,
    `- Metrics: ${result.kpis.map((k) => k.name).join(', ') || '—'}`,
    `- Practices and terms: ${
      result.terms
        .filter((t) => t.inProductSet)
        .map((t) => t.term)
        .join(', ') || '—'
    }`,
    '',
    '_Lexical matches are search aids only. The owner records a disposition for each claim before any canonical content changes._',
    '',
  ].join('\n');
}

if (command === 'add' && target) {
  let captured;
  let captureError;
  try {
    captured = await capture(target, opt('kind'));
  } catch (error) {
    captureError = error instanceof Error ? error.message : String(error);
  }
  const capturedAt = new Date().toISOString();
  const source = {
    source: /^https?:\/\//.test(target) ? target : path.relative(root, path.resolve(target)),
    kind: captured?.kind ?? opt('kind') ?? (/^https?:\/\//.test(target) ? 'web' : 'file'),
    title: opt('title') ?? captured?.title ?? '',
    capturedAt,
    captureStatus: captureError ? 'failed' : 'captured',
    reviewStatus: 'pending',
    disposition: 'pending',
    sha256: captured ? createHash('sha256').update(captured.text).digest('hex') : null,
    words: captured?.text.split(/\s+/).filter(Boolean).length ?? 0,
    ...(captureError ? { error: captureError } : {}),
    ...(captured?.note ? { note: captured.note } : {}),
  };
  const result = captureError
    ? { tools: [], kpis: [], terms: [], excerpts: [] }
    : analyse(captured.text, vocabulary());
  const name = `${capturedAt.slice(0, 10)}-${slugOf(source.title || target)}`;
  mkdirSync(path.join(dir, 'sources'), { recursive: true });
  mkdirSync(path.join(dir, 'proposals'), { recursive: true });
  writeFileSync(
    path.join(dir, 'sources', `${name}.json`),
    `${JSON.stringify({ ...source, ...result }, null, 2)}\n`,
  );
  writeFileSync(path.join(dir, 'proposals', `${name}.md`), proposal(source, result));
  if (captureError) {
    console.error(`${name}: capture failed; no analysis run. See knowledge/proposals/${name}.md`);
    process.exitCode = 1;
  } else {
    const fresh = result.terms.filter((t) => !t.inProductSet).length;
    console.log(
      `${name}: ${source.words} words · ${result.tools.length} tools · ${result.kpis.length} metrics · ${result.terms.length} terms (${fresh} candidate terms not matched in the product set) → knowledge/proposals/${name}.md`,
    );
  }
} else if (command === 'list') {
  const sources = existsSync(path.join(dir, 'sources')) ? readdirSync(path.join(dir, 'sources')).sort() : [];
  for (const f of sources) {
    const s = JSON.parse(readFileSync(path.join(dir, 'sources', f), 'utf8'));
    console.log(
      `${s.capturedAt.slice(0, 10)}  ${s.kind.padEnd(5)}  ${s.captureStatus ?? 'legacy'}  ${s.disposition ?? 'pending'}  ${s.title || s.source}`,
    );
  }
} else {
  console.error(
    'Usage: npm run knowledge -- add <url|file> [--kind web|video|file|chat] [--title "…"] | list',
  );
  process.exit(1);
}
