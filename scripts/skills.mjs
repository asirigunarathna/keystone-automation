/**
 * Agent skills (#289): Keystone practice packaged for clients' coding agents, each with evals that
 * prove its claims against the code — no model calls (ADR 0011). A skill fails its evals when a
 * command, rule, file or export it cites is gone, or when its worked example breaks the gates.
 *
 *   node scripts/skills.mjs eval      (part of npm run verify)
 *   node scripts/skills.mjs list
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { nodeBin, packageArgs } from './lib/bin.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'skills');
const TRUST = ['draft', 'reviewed', 'trusted'];
const skills = existsSync(dir)
  ? readdirSync(dir).filter((d) => existsSync(path.join(dir, d, 'SKILL.md')))
  : [];
const scripts = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).scripts;
const rulesDir = path.join(root, 'rules');
const ruleIds = existsSync(rulesDir)
  ? new Set(
      readdirSync(rulesDir).flatMap((f) =>
        JSON.parse(readFileSync(path.join(rulesDir, f), 'utf8')).rules.map((r) => r.id),
      ),
    )
  : undefined; // client exports carry no rule base
const publicApi = [
  'src/index.ts',
  'src/core/index.ts',
  ...readdirSync(path.join(root, 'src/modules')).map((m) => `src/modules/${m}/index.ts`),
]
  .filter((f) => existsSync(path.join(root, f)))
  .map((f) => readFileSync(path.join(root, f), 'utf8'))
  .join('\n');

const [command] = process.argv.slice(2);
let failed = 0;

function parseFrontmatter(md) {
  if (!md.startsWith('---\n')) return {};
  const frontMatter = md.slice(4).split('\n---')[0];
  const meta = {};
  let inMetadata = false;
  for (const line of frontMatter.split('\n')) {
    const topLevel = /^([a-zA-Z][\w-]*):[ \t]*(.*)$/.exec(line);
    if (topLevel) {
      inMetadata = topLevel[1] === 'metadata';
      if (!inMetadata) meta[topLevel[1]] = topLevel[2].trim();
      continue;
    }
    const nested = inMetadata && /^[ \t]+([a-zA-Z][\w-]*):[ \t]*(.*)$/.exec(line);
    if (nested) meta[nested[1]] = nested[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return meta;
}

for (const name of skills) {
  const md = readFileSync(path.join(dir, name, 'SKILL.md'), 'utf8');
  const meta = parseFrontmatter(md);
  if (command === 'list') {
    console.log(`${meta.name} ${meta.version} [${meta.trust}] — ${meta.description}`);
    continue;
  }
  const evals = JSON.parse(readFileSync(path.join(dir, name, 'evals.json'), 'utf8'));
  const problems = [];
  for (const k of ['name', 'description']) if (!meta[k]) problems.push(`frontmatter: ${k} missing`);
  if (meta.name && meta.name !== name) problems.push(`frontmatter: name must match directory "${name}"`);
  if (meta.name && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(meta.name) || meta.name.length > 64))
    problems.push('frontmatter: name must be 1-64 lowercase letters, numbers or single hyphens');
  if (meta.description?.length > 1024)
    problems.push('frontmatter: description must be at most 1024 characters');
  if (!meta.version) problems.push('frontmatter metadata: version missing');
  if (!TRUST.includes(meta.trust)) problems.push(`frontmatter metadata: trust must be ${TRUST.join('|')}`);
  for (const c of evals.commands ?? [])
    if (!scripts[c]) problems.push(`command "npm run ${c}" does not exist`);
  if (ruleIds)
    for (const r of evals.rules ?? []) if (!ruleIds.has(r)) problems.push(`rule ${r} does not exist`);
  for (const f of evals.files ?? [])
    if (!existsSync(path.join(root, f))) problems.push(`file ${f} does not exist`);
  for (const e of evals.exports ?? [])
    if (!new RegExp(`\\b${e}\\b`).test(publicApi)) problems.push(`export ${e} is not in the public API`);
  if (evals.example) {
    const lint = spawnSync(
      nodeBin,
      packageArgs('eslint', 'eslint', ['--stdin', '--stdin-filename', evals.example.lintAs]),
      {
        cwd: root,
        input: readFileSync(path.join(dir, name, evals.example.file), 'utf8'),
        encoding: 'utf8',
      },
    );
    if (lint.status !== 0) problems.push(`worked example fails the gates:\n${lint.stdout.trim()}`);
  }
  if (problems.length) failed++;
  console.log(
    `${problems.length ? '✗' : '✓'} ${meta.name ?? name} ${meta.version ?? ''} [${meta.trust ?? '?'}]${problems.map((p) => `\n  - ${p}`).join('')}`,
  );
}
if (command === 'eval') {
  console.log(`skills: ${skills.length - failed}/${skills.length} pass their evals`);
  process.exit(failed ? 1 : 0);
}
