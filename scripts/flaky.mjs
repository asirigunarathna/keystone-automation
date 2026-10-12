/**
 * Flaky detector (#109, rule EXE-004): reads the run history (reports/history.jsonl, written by the
 * summary reporter) and lists cases that passed only on retry in at least --min of the last --runs.
 *
 *   npm run flaky [-- --runs 20 --min 2 --client <name> --history <file> --cards]
 *
 * --cards opens one quarantine card per flaky case on the board (deterministic; a person adds the
 * @quarantine tag and fixes or deletes the test within two weeks).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';
import { nodeBin } from './lib/bin.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);
const runs = Number(opt('runs', 20));
const min = Number(opt('min', 2));
const client = opt('client');
const historyFile = path.resolve(root, opt('history', 'reports/history.jsonl'));

if (!existsSync(historyFile)) {
  console.log('flaky: no run history yet');
  process.exit(0);
}
const history = readFileSync(historyFile, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .filter((r) => !client || r.client === client)
  .slice(-runs);

const counts = new Map();
for (const run of history) {
  for (const u of run.unstable ?? []) {
    const c = counts.get(u.key) ?? { flaky: 0, failed: 0 };
    if (u.outcome === 'flaky') c.flaky += 1;
    else c.failed += 1;
    counts.set(u.key, c);
  }
}
const flaky = [...counts].filter(([, c]) => c.flaky >= min).sort((a, b) => b[1].flaky - a[1].flaky);

const lines = [
  '# Flaky cases',
  '',
  `${flaky.length} case(s) passed only on retry in at least ${min} of the last ${history.length} runs${client ? ` for ${client}` : ''}.`,
  '',
  '| Flaky runs | Failed runs | Case |',
  '| --- | --- | --- |',
  ...flaky.map(([key, c]) => `| ${c.flaky} | ${c.failed} | \`${key}\` |`),
];
mkdirSync(path.join(root, 'reports'), { recursive: true });
writeFileSync(path.join(root, 'reports/flaky.md'), `${lines.join('\n')}\n`);
console.log(`flaky: ${flaky.length} case(s) over ${history.length} runs → reports/flaky.md`);

if (argv.includes('--cards')) {
  for (const [key, c] of flaky) {
    const title = `Quarantine flaky case: ${key.split(' ').slice(1).join(' ').slice(0, 80)}`;
    execFileSync(
      nodeBin,
      [
        path.join(import.meta.dirname, 'board.mjs'),
        'card',
        '--parent',
        '100',
        '--priority',
        'P1',
        '--size',
        'S',
        '--type',
        'test',
        '--area',
        'client',
        '--track',
        'Product',
        '--milestone',
        'Backlog',
        '--title',
        title,
        '--summary',
        'A flaky case is quarantined with @quarantine and fixed or deleted within two weeks (EXE-004).',
        '--context',
        `${key} passed only on retry in ${c.flaky} of the last ${history.length} runs.`,
        '--done',
        'Root cause fixed and @quarantine removed, or the case deleted.',
      ],
      { stdio: 'inherit', cwd: root },
    );
  }
}
