/**
 * Failure knowledge base (#278): remember how a failure was fixed, so the next similar failure
 * shows the fix in the run summary with a confidence score. Local to the client workspace; error
 * text is redacted before it is stored (DAT-001, SEC-001).
 *
 *   npm run failures -- learn --client <c> --failure <n> --fix "<what fixed it>" [--by <name>]
 *       n = position of the failure in reports/summary.json (1 = first)
 *   npm run failures -- list --client <c>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';

const [command, ...argv] = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const client = opt('client');
if (!client || !['learn', 'list'].includes(command)) {
  console.error('Usage: npm run failures -- learn|list --client <c> [--failure <n> --fix "<text>"]');
  process.exit(1);
}
const kbFile = path.join(workspaceOf(client), 'failure-kb.json');
const kb = existsSync(kbFile) ? JSON.parse(readFileSync(kbFile, 'utf8')) : [];

const redact = (s) =>
  s
    .replace(/[A-Z0-9._%+-]{1,64}@[A-Z0-9-]{1,63}(?:\.[A-Z0-9-]{1,63}){0,8}\.[A-Z]{2,24}/gi, '<email>')
    .replace(/(bearer|token|password|secret|api[-_]?key)[=:\s"]+\S+/gi, '$1 <redacted>')
    .replace(/[A-Za-z0-9_-]{32,}/g, '<token>')
    .replace(/\?[^\s"']+/g, '?<query>');

if (command === 'list') {
  for (const [i, e] of kb.entries())
    console.log(`${i + 1}. ${e.error.split('\n')[0].slice(0, 90)}\n   fix: ${e.fix}`);
  process.exit(0);
}
const n = Number(opt('failure') ?? 1);
const fix = opt('fix');
const summary = JSON.parse(readFileSync(path.join(root, 'reports/summary.json'), 'utf8'));
const failure = summary.failures?.[n - 1];
if (!failure || !fix || fix.length < 5) {
  console.error(`No failure #${n} in reports/summary.json, or --fix missing`);
  process.exit(1);
}
kb.push({
  error: redact(failure.error).slice(0, 500),
  fix,
  category: failure.cause?.split(' ')[0],
  addedBy: opt('by') ?? 'owner',
  addedAt: new Date().toISOString().slice(0, 10),
});
writeFileSync(kbFile, `${JSON.stringify(kb, null, 2)}\n`);
console.log(
  `failures: learned fix for "${failure.title}" (${kb.length} entries in ${path.relative(root, kbFile)})`,
);
