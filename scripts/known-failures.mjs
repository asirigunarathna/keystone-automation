/**
 * Known-failure candidates (#256, rule DEF-002): cases that failed in at least --min of the last
 * --runs runs (reports/history.jsonl) become DISABLED entries in
 * clients/<client>/known-failures.candidates.json. A person reviews them, adds the bug link and
 * moves the accepted ones into known-failures.json. Nothing is ever enabled automatically.
 *
 *   npm run known-failures -- --client <name> [--runs 10 --min 2 --history <file>]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { clientDir as workspaceOf, projectRoot as root } from './lib/project.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);
const client = opt('client');
if (!client) {
  console.error('Usage: npm run known-failures -- --client <name> [--runs 10 --min 2]');
  process.exit(1);
}
const runs = Number(opt('runs', 10));
const min = Number(opt('min', 2));
const historyFile = path.resolve(root, opt('history', 'reports/history.jsonl'));
const clientDir = workspaceOf(client);
const registered = existsSync(path.join(clientDir, 'known-failures.json'))
  ? JSON.parse(readFileSync(path.join(clientDir, 'known-failures.json'), 'utf8')).failures.map((f) => f.case)
  : [];

const history = existsSync(historyFile)
  ? readFileSync(historyFile, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .filter((r) => r.client === client)
      .slice(-runs)
  : [];
const failing = new Map();
for (const run of history) {
  for (const u of run.unstable ?? []) {
    if (u.outcome !== 'unexpected') continue;
    const title = u.key.slice(u.key.indexOf(' ') + 1);
    const c = failing.get(title) ?? { count: 0, envs: new Set() };
    c.count += 1;
    c.envs.add(run.env);
    failing.set(title, c);
  }
}
const expires = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
const candidates = [...failing]
  .filter(([title, c]) => c.count >= min && !registered.some((r) => title.includes(r)))
  .map(([title, c]) => ({
    case: title,
    contains: false,
    envs: [...c.envs].sort((a, b) => a.localeCompare(b, 'en')),
    bug: 'TBD',
    reason: `Candidate: failed in ${c.count} of the last ${history.length} runs; confirm it is a known defect.`,
    reviewedBy: 'TBD',
    expires,
    enabled: false,
  }));
const out = path.join(clientDir, 'known-failures.candidates.json');
writeFileSync(out, `${JSON.stringify({ failures: candidates }, null, 2)}\n`);
console.log(
  `known-failures: ${candidates.length} candidate(s) from ${history.length} runs → ${path.relative(root, out)} (all disabled; review before use)`,
);
