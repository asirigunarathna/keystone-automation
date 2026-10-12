/**
 * Test design check (#383; rules DES-001, DES-010, STR-007): from the test list (no execution) and
 * the client profile, high-risk domains must show how their cases were designed.
 *
 *   DES-001  every case in a high-risk domain names its technique (@technique:<name>)
 *   DES-010  every high-risk domain combines a specification-based and an experience-based technique
 *   STR-007  every @risk tag names a risk in the plan, and every risk scoring 12 or more has a case
 *
 *   npm run design -- --client <name> [--env <env>] [--list <playwright --list json>] [--strict]
 * Lists the client's tests with `playwright test --list --reporter=json` unless --list is given.
 * Writes reports/design.md; --strict exits 1 on any finding.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';
import { nodeBin, packageArgs } from './lib/bin.mjs';

/** Mirrors TECHNIQUE_FAMILIES in src/core/tags.ts (CLI tools do not load the TypeScript core). */
export const TECHNIQUE_FAMILIES = {
  specification: [
    'equivalence-partitioning',
    'boundary-value',
    'decision-table',
    'cause-effect',
    'state-transition',
    'pairwise',
    'classification-tree',
    'use-case',
    'domain-analysis',
    'contract',
    'property-based',
    'metamorphic',
    'operational-profile',
  ],
  structure: ['statement', 'decision', 'condition', 'mc-dc', 'path', 'data-flow'],
  experience: ['error-guessing', 'checklist', 'exploratory', 'attack', 'defect-taxonomy'],
};
const familyOf = (t) => Object.keys(TECHNIQUE_FAMILIES).find((f) => TECHNIQUE_FAMILIES[f].includes(t));
const HIGH_SCORE = 12;

/** Unique cases ({file, title, tags without "@"}) from Playwright's JSON list output. */
export function casesFromList(list) {
  const out = new Map();
  const walk = (node) => {
    for (const spec of node.specs ?? []) {
      const key = `${spec.file} › ${spec.title}`;
      if (!out.has(key)) out.set(key, { file: spec.file, title: spec.title, tags: spec.tags ?? [] });
    }
    for (const child of node.suites ?? []) walk(child);
  };
  for (const s of list.suites ?? []) walk(s);
  return [...out.values()];
}

/**
 * The environment for listing the suite: test design is judged on every case the team wrote, so
 * the run policy's trigger filter and the quarantine filter are lifted (#445: a PR run listed only
 * @smoke and @sanity cases and reported the regression techniques missing).
 */
export function listEnv(env, client, testEnv) {
  const out = { ...env, CLIENT: client, TEST_ENV: testEnv, RUN_QUARANTINE: 'true' };
  delete out.RUN_TRIGGER;
  return out;
}

/**
 * The Playwright list from `--list --reporter=json` output. A delivery with scaffolds only has no
 * tests yet: Playwright reports "No tests found" and exits 1, which is an empty list, not an error
 * (#419). Any other error, or output that is not the JSON report, throws.
 */
export function parseList(stdout) {
  let list;
  try {
    list = JSON.parse(stdout);
  } catch {
    throw new Error('playwright did not return a JSON test list');
  }
  const errors = (list.errors ?? []).map((e) => e.message ?? '').filter((m) => !/No tests found/.test(m));
  if (errors.length) throw new Error(errors.join('\n').slice(0, 2000));
  return list;
}

/** Findings per rule for the cases against the profile's domains and plan risks. */
export function designFindings(cases, profile) {
  const out = [];
  const value = (c, prefix) =>
    c.tags.filter((t) => t.startsWith(`${prefix}:`)).map((t) => t.slice(prefix.length + 1));
  const high = profile.domains.filter((d) => d.risk === 'high').map((d) => d.name);
  const risks = profile.plan?.risks ?? [];
  for (const domain of high) {
    const mine = cases.filter((c) => value(c, 'domain').includes(domain));
    for (const c of mine.filter((x) => !value(x, 'technique').length))
      out.push({ rule: 'DES-001', where: domain, finding: `"${c.title}" names no @technique` });
    const families = new Set(mine.flatMap((c) => value(c, 'technique').map(familyOf)));
    for (const f of ['specification', 'experience'])
      if (mine.length && !families.has(f))
        out.push({
          rule: 'DES-010',
          where: domain,
          finding: `no ${f}-based technique in a high-risk domain`,
        });
    if (!mine.length) out.push({ rule: 'DES-001', where: domain, finding: 'high-risk domain has no cases' });
  }
  const tagged = new Set(cases.flatMap((c) => value(c, 'risk')));
  for (const id of tagged)
    if (!risks.some((r) => r.id === id))
      out.push({ rule: 'STR-007', where: id, finding: `@risk:${id} is not in the plan's risk register` });
  for (const r of risks.filter((x) => x.likelihood * x.impact >= HIGH_SCORE && !tagged.has(x.id)))
    out.push({
      rule: 'STR-007',
      where: r.id,
      finding: `risk scoring ${r.likelihood * r.impact} has no case tagged @risk:${r.id}`,
    });
  return out;
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
  const client = opt('client');
  const profileFile = client && path.join(workspaceOf(client), 'profile.json');
  if (!client || !existsSync(profileFile)) {
    console.error(
      'Usage: npm run design -- --client <name> [--env <env>] [--list <file>] [--strict]   (needs profile.json)',
    );
    process.exit(1);
  }
  const profile = JSON.parse(readFileSync(profileFile, 'utf8'));
  let list;
  if (opt('list')) list = JSON.parse(readFileSync(path.resolve(opt('list')), 'utf8'));
  else {
    const r = spawnSync(
      nodeBin,
      packageArgs('@playwright/test', 'playwright', ['test', '--list', '--reporter=json']),
      {
        cwd: root,
        encoding: 'utf8',
        env: listEnv(process.env, client, opt('env') ?? profile.environments[0]),
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    try {
      list = parseList(r.stdout);
    } catch (e) {
      console.error(`design: could not list tests\n${e.message}\n${r.stderr.slice(-2000)}`);
      process.exit(1);
    }
  }
  const findings = designFindings(casesFromList(list), profile);
  const reports = path.join(root, 'reports');
  mkdirSync(reports, { recursive: true });
  writeFileSync(
    path.join(reports, 'design.md'),
    [
      `# Test design — ${client}`,
      '',
      `High-risk domains: ${
        profile.domains
          .filter((d) => d.risk === 'high')
          .map((d) => d.name)
          .join(', ') || 'none'
      }.`,
      '',
      '## Findings',
      '',
      ...(findings.length
        ? findings.map((f) => `- **${f.rule}** ${f.where}: ${f.finding}`)
        : ['- None: high-risk domains name and combine their techniques, and risks are traced to cases.']),
      '',
    ].join('\n'),
  );
  console.log(`design: ${findings.length} finding(s) → reports/design.md`);
  if (argv.includes('--strict') && findings.length) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
