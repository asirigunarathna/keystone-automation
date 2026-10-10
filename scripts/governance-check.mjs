/**
 * Governance check (#385, #399), part of npm run verify:
 *   SEC-005  every GitHub Actions workflow Keystone owns or generates declares top-level permissions
 *            and never grants write-all, so automation tokens carry only what their runs need
 *   DEL-004  the client framework template ships the handover kit (onboarding, contributing,
 *            glossary, local-first run instructions)
 *
 *   node scripts/governance-check.mjs
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const DIRS = ['.github/workflows', 'templates/ci'];
const KIT = {
  'ONBOARDING.md': 'npx keystone',
  'CONTRIBUTING.md': '@technique',
  'GLOSSARY.md': 'Severity and priority',
  'README.md': 'Run locally first',
};

/** Findings for the client template directory's handover kit (DEL-004). */
export function handoverFindings(read) {
  return Object.entries(KIT).flatMap(([file, marker]) => {
    const text = read(file);
    if (text === undefined) return [`${file} missing from the handover kit (DEL-004)`];
    return text.includes(marker) ? [] : [`${file} lacks its expected content "${marker}" (DEL-004)`];
  });
}

/** Findings for one workflow file's text; non-GitHub pipelines (no top-level jobs and on) are skipped. */
export function workflowFindings(text) {
  const top = (key) => new RegExp(`^${key}:`, 'm').test(text);
  if (!top('jobs') || !top('on')) return [];
  const out = [];
  if (!top('permissions')) out.push('no top-level permissions (SEC-005)');
  if (/permissions:\s*write-all/.test(text)) out.push('grants write-all (SEC-005)');
  return out;
}

function main() {
  const findings = DIRS.filter((d) => existsSync(path.join(root, d))).flatMap((d) =>
    readdirSync(path.join(root, d))
      .filter((f) => /\.ya?ml$/.test(f))
      .flatMap((f) =>
        workflowFindings(readFileSync(path.join(root, d, f), 'utf8')).map((x) => `${d}/${f}: ${x}`),
      ),
  );
  const template = path.join(root, 'templates/client');
  if (existsSync(template))
    findings.push(
      ...handoverFindings((f) =>
        existsSync(path.join(template, f)) ? readFileSync(path.join(template, f), 'utf8') : undefined,
      ).map((x) => `templates/client/${x}`),
    );
  if (findings.length) {
    console.error(`governance: ${findings.length} finding(s)\n${findings.join('\n')}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
