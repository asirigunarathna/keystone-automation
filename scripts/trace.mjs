/**
 * End-to-end traceability (#554): per requirement, the story, its development (commits that name it
 * in the code repositories), its testing (the requirement ledger), its delivery (deployments that
 * contain those commits) and the production issues logged against it, with every broken or missing
 * link listed. Rules: scripts/lib/trace-chain.mjs.
 *
 *   npx keystone requirements && npx keystone trace --code-repo <dir> [--code-repo <dir>]...
 *
 * Reads reports/requirements.json, reports/requirement-tickets.json (bugs labelled production),
 * defects.json (found in production), reports/deployments.jsonl and git history (read-only).
 * Writes reports/trace.{md,json}.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tool } from './lib/bin.mjs';
import { clientDir, projectRoot as root } from './lib/project.mjs';
import { chains, productionIssues } from './lib/trace-chain.mjs';

const argv = process.argv.slice(2);
const all = (n) => argv.flatMap((a, i) => (a === `--${n}` ? [argv[i + 1]] : []));
const json = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);
const ledger = json(path.join(root, 'reports/requirements.json'), null);
if (!ledger) {
  console.error('trace: no reports/requirements.json; run npx keystone requirements first');
  process.exit(2);
}
const git = (dir, args) => {
  try {
    return execFileSync(tool('git'), args, {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
};

// Development: every commit in the code repositories, matched to requirements by the chain rules.
const repos = all('code-repo').map((d) => path.resolve(d));
const commits = repos.flatMap((dir) =>
  (git(dir, ['log', '--all', '--format=%H%x09%cI%x09%s']) ?? '')
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [sha, at, subject] = l.split('\t');
      return { repo: path.basename(dir), dir, sha, at, subject };
    }),
);
// Delivery: a deployment contains a commit when it is that commit or a descendant, in the commit's repository.
const contains = (c, d) =>
  Boolean(d.commit) &&
  (d.commit.startsWith(c.sha.slice(0, 7)) ||
    git(c.dir, ['merge-base', '--is-ancestor', c.sha, d.commit]) !== null);
const deployments = existsSync(path.join(root, 'reports/deployments.jsonl'))
  ? readFileSync(path.join(root, 'reports/deployments.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
  : [];
const tickets = json(path.join(root, 'reports/requirement-tickets.json'), { tickets: [] }).tickets;
const defects = json(
  path.join(clientDir(''), 'defects.json'),
  json(path.join(root, 'defects.json'), { defects: [] }),
).defects;
const issues = productionIssues(tickets, defects);
const rows = chains(ledger, { commits, deployments, issues, contains });

const broken = rows.filter((r) => r.gaps.length);
const md = [
  '# Traceability: requirement to production',
  '',
  `${new Date().toISOString().slice(0, 10)} · ${rows.length} requirements · ${broken.length} with broken or missing links · ${commits.length} commits read in ${repos.map((d) => path.basename(d)).join(', ') || 'no code repository (--code-repo)'} · ${deployments.length} deployments · ${issues.length} production issues`,
  '',
  '| Requirement | Story | Development | Testing | Delivery | Production | Links to fix |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...rows.map(
    (r) =>
      `| ${r.requirement} | ${r.story.key} ${r.story.title}${r.story.sprint ? ` (${r.story.sprint})` : ''} | ${r.development.length ? `${r.development.length} commit(s): ${r.development.map((c) => `${c.repo}@${c.sha.slice(0, 7)}`).join(', ')}` : '—'} | ${r.testing.verdict} (${r.testing.automated} automated, ${r.testing.manual} manual of ${r.testing.criteria}) | ${r.delivery.length ? r.delivery.map((d) => `${d.env} ${d.at.slice(0, 10)}`).join(', ') : '—'} | ${r.production.length ? r.production.map((p) => `${p.key}${p.shouldHaveCaught.length ? ` (should have caught: ${p.shouldHaveCaught.join('; ')})` : ''}`).join(', ') : 'none'} | ${r.gaps.join('; ') || '—'} |`,
  ),
  '',
].join('\n');
mkdirSync(path.join(root, 'reports'), { recursive: true });
writeFileSync(path.join(root, 'reports/trace.md'), md);
writeFileSync(
  path.join(root, 'reports/trace.json'),
  `${JSON.stringify({ at: new Date().toISOString(), requirements: rows }, null, 2)}\n`,
);
console.log(`trace: ${rows.length} requirements, ${broken.length} with links to fix → reports/trace.md`);
