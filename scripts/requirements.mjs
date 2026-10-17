/**
 * Requirement verification ledger (#535): every story and acceptance criterion in the client's
 * tracker gets a verdict from executed evidence — the run, case, steps and commit behind it — never
 * from a link alone. Verdicts and rules: scripts/lib/requirement-verdicts.mjs.
 *
 *   npx keystone requirements [--env <required env>] [--code-repo <dir>]... [--stories <file.json>]
 *
 * Stories come from the tracker adapter (or a JSON file of tickets); criteria are written in each
 * story as "AC-1: …" lines and an optional "Requirement: <id>" line; cases link to a criterion with
 * the tag @ac:<requirement>/AC-<n>. Code links are commits that name "<requirement>/AC-<n>".
 * Writes reports/requirements.{md,json}.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { nodeBin, packageArgs, tool } from './lib/bin.mjs';
import { projectRoot as root } from './lib/project.mjs';
import { ledger } from './lib/requirement-verdicts.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const all = (n) => argv.flatMap((a, i) => (a === `--${n}` ? [argv[i + 1]] : []));
const json = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);

// Stories: a file, or the tracker through the client's adapter (read-only).
let tickets;
if (opt('stories')) tickets = json(path.resolve(opt('stories')), []);
else {
  const env = { ...process.env, KEYSTONE_REQUIREMENTS_TASK: '1' };
  delete env.RUN_TRIGGER;
  spawnSync(
    nodeBin,
    packageArgs('@playwright/test', 'playwright', [
      'test',
      '--project=keystone-requirements',
      '--reporter=line',
    ]),
    {
      cwd: root,
      env,
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  tickets = json(path.join(root, 'reports/requirement-tickets.json'), { tickets: [] }).tickets;
}

// The latest run, its environment and the commit of the tests that ran.
const results = json(path.join(root, 'reports/keystone-results.json'), null);
const requiredEnv = opt('env') ?? results?.env ?? 'local';
const git = (dir, args) => {
  try {
    return execFileSync(tool('git'), args, {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
};
const run = {
  id: results?.id ?? 'none',
  at: results?.finishedAt ?? results?.startedAt ?? '',
  env: results?.env ?? 'none',
  requiredEnv,
  envOk: Boolean(results) && results.env === requiredEnv,
  commit: results?.ci?.commit ?? git(root, ['rev-parse', '--short', 'HEAD']),
};
const cases = (results?.suites ?? []).flatMap((s) => s.cases);
const trace = json(path.join(root, 'reports/defect-trace.json'), { defects: [] });
const defectOf = (title) => trace.defects.find((d) => d.links.some((l) => l.case === title))?.id;

// Code links: commits naming a criterion, in the given repositories (default: this one).
const codeLinks = {};
for (const dir of all('code-repo').length ? all('code-repo').map((d) => path.resolve(d)) : [root])
  for (const line of git(dir, ['log', '--format=%h %s', '-E', '--grep', '[A-Za-z][A-Za-z0-9._-]*/AC-[0-9]+'])
    .split('\n')
    .filter(Boolean)) {
    // A link starts where no id character precedes it, so the scan stays linear (#602, S8786).
    for (const m of line.matchAll(/(?<![\w.-])([A-Za-z][\w.-]*\/AC-\d+)/g))
      (codeLinks[m[1]] ??= []).push(`${path.basename(dir)}@${line.split(' ')[0]}`);
  }

// Manual sessions (#553), recorded with npx keystone manual session.
const sessionsFile = path.join(root, 'manual/sessions.jsonl');
const sessions = existsSync(sessionsFile)
  ? readFileSync(sessionsFile, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
  : [];
// Bugs ride along for the traceability chain (#554); the ledger is stories and epics.
const result = ledger(
  tickets.filter((t) => t.type !== 'bug'),
  { run, cases, codeLinks, defectOf, sessions },
);
const at = new Date().toISOString();
const ICON = {
  Verified: '✅',
  'Partially verified': '🟡',
  Failing: '❌',
  Stale: '🕓',
  Unverified: '⚪',
  Missing: '⬜',
};
const md = [
  '# Requirement verification ledger',
  '',
  `${at.slice(0, 10)} · ${result.requirements.length} requirements, ${result.requirements.reduce((n, r) => n + r.criteria.length, 0)} acceptance criteria · evidence from run ${run.id.slice(0, 8)} (${run.env}, ${run.at.slice(0, 16)}, commit ${run.commit || '—'}) · required environment ${requiredEnv}`,
  '',
  `Requirements: ${
    Object.entries(result.byRequirement)
      .map(([k, v]) => `${k} ${v}`)
      .join(' · ') || 'none'
  }`,
  `Criteria: ${
    Object.entries(result.byCriterion)
      .map(([k, v]) => `${k} ${v}`)
      .join(' · ') || 'none'
  }`,
  '',
  ...result.requirements.flatMap((r) => [
    `## ${ICON[r.verdict] ?? ''} ${r.requirement} — ${r.title} (${r.verdict})`,
    '',
    `Story ${r.key} ${r.url ?? ''}`.trim(),
    '',
    '| Criterion | Verdict | Evidence |',
    '| --- | --- | --- |',
    ...r.criteria.map((c) => {
      const ev = c.evidence
        .map(
          (e) =>
            `${e.status}: ${e.case}${e.defect ? ` (defect ${e.defect})` : ''}${e.steps.length ? ` — steps: ${e.steps.join('; ')}` : ''}`,
        )
        .join('<br>');
      const extra = [c.code.length ? `code ${c.code.join(', ')}` : '', c.why ?? '']
        .filter(Boolean)
        .join('; ');
      return `| ${c.id}: ${c.text} | ${ICON[c.verdict] ?? ''} ${c.verdict} | ${[ev, extra].filter(Boolean).join('<br>') || `no case tagged ${c.tag}`} |`;
    }),
    '',
  ]),
].join('\n');
mkdirSync(path.join(root, 'reports'), { recursive: true });
writeFileSync(path.join(root, 'reports/requirements.md'), md);
writeFileSync(
  path.join(root, 'reports/requirements.json'),
  `${JSON.stringify({ at, run, ...result }, null, 2)}\n`,
);
console.log(
  `requirements: ${result.requirements.length} requirements (${Object.entries(result.byRequirement)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ')}) → reports/requirements.{md,json}`,
);
