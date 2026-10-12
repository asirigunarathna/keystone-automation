/**
 * Guided client setup (#487): builds a client's profile by asking, with defaults and validation,
 * instead of editing JSON; then offers to generate the framework.
 *
 *   npm run ks -- client new [--from <profile.json>] [--out <profile.json>] [--generate]
 *   npm run ks -- client new --answers <answers.json> --out <profile.json>   (scripted, for CI and tests)
 *
 * --from re-runs on an existing profile: every answer defaults to what it already says. The profile
 * is checked against the generator's schema (scripts/lib/profile.mjs) before it is written.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { z } from 'zod';
import { nodeBin } from './lib/bin.mjs';
import { guide } from './lib/guided.mjs';
import { profileSchema } from './lib/profile.mjs';

const root = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const readJson = (file) => JSON.parse(readFileSync(path.resolve(file), 'utf8'));
const catalogue = readJson(path.join(root, 'catalogue/capabilities.json')).capabilities;
const from = opt('from') ? readJson(opt('from')) : {};

let ask;
let close = () => {};
if (opt('answers')) {
  // Scripted answers: a missing id takes the default; a wrong one fails the run with its reason.
  const answers = readJson(opt('answers'));
  ask = async (q) => {
    if (q.retry) throw new Error(`answers file: ${q.text}`);
    return answers[q.id] ?? '';
  };
} else if (!process.stdin.isTTY) {
  // Piped input (a script or a here-document): one answer per line, in question order.
  const lines = readFileSync(0, 'utf8').split('\n');
  ask = async (q) => {
    if (q.retry) throw new Error(q.text);
    const line = lines.shift() ?? '';
    console.log(`${q.text}${q.default ? ` [${q.default}]` : ''}: ${line}`);
    return line;
  };
} else {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  close = () => rl.close();
  ask = async (q) => {
    if (q.retry) {
      console.log(`  ✗ ${q.text}`);
      return '';
    }
    return rl.question(`${q.text}${q.default ? ` [${q.default}]` : ''}: `);
  };
}

try {
  const profile = await guide(ask, { catalogue, from });
  const checked = profileSchema.safeParse(profile);
  if (!checked.success) throw new Error(`the profile is not valid:\n${z.prettifyError(checked.error)}`);
  const out = path.resolve(opt('out') ?? path.join(root, 'clients', profile.client, 'profile.json'));
  writeFileSync(out, `${JSON.stringify(profile, null, 2)}\n`);
  console.log(
    `profile written: ${path.relative(process.cwd(), out)} (${profile.systems.length} systems, ${profile.domains.length} domains, ${profile.wants.length} capabilities)`,
  );
  if (argv.includes('--generate')) {
    const r = spawnSync(
      nodeBin,
      [
        path.join(root, 'scripts/generate-client.mjs'),
        '--profile',
        out,
        ...(opt('repo') ? ['--repo', opt('repo')] : []),
      ],
      {
        stdio: 'inherit',
        cwd: root,
      },
    );
    process.exitCode = r.status ?? 1;
  } else console.log(`next: npm run ks -- init --profile ${path.relative(process.cwd(), out)}`);
} catch (e) {
  console.error(`client new: ${e.message}`);
  process.exitCode = 1;
} finally {
  close();
}
