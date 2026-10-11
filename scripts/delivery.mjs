/**
 * Versioned client deliveries (#364, ADR 0015): what each client received, as a reproducible
 * release candidate in the Keystone repo. Client-written tests never come here.
 *
 *   npm run ks -- delivery init    --client <c> --profile <profile.json>
 *   npm run ks -- delivery release --client <c> --version <x.y.z> --notes "<what changed>" [--no-tag]
 *   npm run ks -- delivery build   --client <c> --version <x.y.z> --repo <dir>
 *   npm run ks -- delivery list
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { nodeBin, tool } from './lib/bin.mjs';

const root = path.resolve(import.meta.dirname, '..');
const [sub, ...argv] = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const deliveries = path.resolve(opt('deliveries') ?? path.join(root, 'deliveries'));
const die = (msg) => {
  console.error(msg);
  process.exit(1);
};
const client = opt('client');
const dir = path.join(deliveries, client ?? '');
const recordFile = path.join(dir, 'delivery.json');
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const newer = (a, b) => {
  const [x, y] = [a.match(SEMVER).slice(1).map(Number), b.match(SEMVER).slice(1).map(Number)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};
const generate = (profile, out, extra = []) =>
  spawnSync(
    nodeBin,
    [path.join(root, 'scripts/generate-client.mjs'), '--profile', profile, ...extra, ...out],
    { cwd: root, encoding: 'utf8' },
  );

if (sub === 'list') {
  if (!existsSync(deliveries)) process.exit(0);
  for (const c of readdirSync(deliveries)) {
    const f = path.join(deliveries, c, 'delivery.json');
    if (!existsSync(f)) continue;
    const r = JSON.parse(readFileSync(f, 'utf8'));
    const last = r.releases.at(-1);
    console.log(
      `${c}: ${last ? `v${last.version} on Keystone ${last.keystone} (${last.date})` : 'no release yet'} — ${r.releases.length} release(s)`,
    );
  }
} else if (sub === 'init') {
  const profile = opt('profile');
  if (!client || !profile) die('Usage: npm run ks -- delivery init --client <c> --profile <profile.json>');
  if (existsSync(recordFile)) die(`deliveries/${client} exists`);
  mkdirSync(dir, { recursive: true });
  copyFileSync(path.resolve(profile), path.join(dir, 'profile.json'));
  writeFileSync(recordFile, `${JSON.stringify({ client, releases: [] }, null, 2)}\n`);
  writeFileSync(path.join(dir, 'CHANGELOG.md'), `# ${client} deliveries\n`);
  console.log(`delivery record created: deliveries/${client}/`);
} else if (sub === 'release') {
  const [version, notes] = [opt('version'), opt('notes')];
  if (!client || !version || !notes)
    die('Usage: npm run ks -- delivery release --client <c> --version <x.y.z> --notes "<what changed>"');
  if (!SEMVER.test(version)) die(`"${version}" is not x.y.z`);
  if (!existsSync(recordFile)) die(`No deliveries/${client}: run delivery init first`);
  const record = JSON.parse(readFileSync(recordFile, 'utf8'));
  const last = record.releases.at(-1);
  if (last && !newer(version, last.version)) die(`v${version} must be newer than v${last.version}`);
  // Decisions come from a throwaway generation of exactly what would be delivered.
  const tmp = path.join(root, '.cache', 'delivery', client);
  rmSync(tmp, { recursive: true, force: true });
  const overrides = path.join(dir, 'keystone.rules.json');
  if (existsSync(overrides)) {
    mkdirSync(tmp, { recursive: true });
    copyFileSync(overrides, path.join(tmp, 'keystone.rules.json'));
  }
  const res = generate(path.join(dir, 'profile.json'), ['--repo', tmp]);
  if (res.status !== 0) die(res.stderr);
  const decisions = readFileSync(path.join(tmp, 'keystone.decisions.json'), 'utf8');
  const ip = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const packs = JSON.parse(decisions)
    .decisions.filter((d) => d.kind === 'pack')
    .map((d) => d.key);
  const release = {
    version,
    date: new Date().toISOString().slice(0, 10),
    keystone: ip.version,
    // The registry name behind the alias clients import (#414), as ks init --repo writes it.
    runtime: `npm:${ip.keystoneRuntime.package}@^${ip.version}`,
    packs,
    decisions: createHash('sha256').update(decisions).digest('hex').slice(0, 12),
    profile: createHash('sha256')
      .update(readFileSync(path.join(dir, 'profile.json')))
      .digest('hex')
      .slice(0, 12),
    notes,
  };
  record.releases.push(release);
  writeFileSync(recordFile, `${JSON.stringify(record, null, 2)}\n`);
  writeFileSync(
    path.join(dir, 'CHANGELOG.md'),
    `${readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8').trimEnd()}\n\n## v${version} — ${release.date}\n\nKeystone ${ip.version} · packs: ${packs.join(', ')}\n\n${notes}\n`,
  );
  rmSync(tmp, { recursive: true, force: true });
  console.log(`delivery ${client} v${version} recorded (Keystone ${ip.version}, ${packs.length} packs)`);
  if (!argv.includes('--no-tag')) {
    // A local tag only; pushing it is the owner's decision.
    const tag = `delivery/${client}/v${version}`;
    execFileSync(tool('git'), ['tag', '-a', tag, '-m', `${client} delivery v${version}: ${notes}`], {
      cwd: root,
    });
    console.log(`tagged ${tag} (local). Push with: git push origin ${tag}`);
  }
} else if (sub === 'build') {
  const [version, repo] = [opt('version'), opt('repo')];
  if (!client || !version || !repo)
    die('Usage: npm run ks -- delivery build --client <c> --version <x.y.z> --repo <dir>');
  const record = JSON.parse(readFileSync(recordFile, 'utf8'));
  const release = record.releases.find((r) => r.version === version);
  if (!release) die(`No delivery v${version} for ${client}`);
  const overrides = path.join(dir, 'keystone.rules.json');
  if (existsSync(overrides) && !existsSync(path.join(repo, 'keystone.rules.json'))) {
    mkdirSync(repo, { recursive: true });
    copyFileSync(overrides, path.join(repo, 'keystone.rules.json'));
  }
  const res = generate(path.join(dir, 'profile.json'), [
    '--repo',
    repo,
    '--runtime',
    release.runtime,
    // The delivered package-lock.json; --no-lock skips the registry (offline rebuilds, tests).
    ...(argv.includes('--no-lock') ? [] : ['--lock']),
  ]);
  if (res.status !== 0) die(res.stderr);
  // The client licence (ADR 0016) is Keystone's to issue: the recorded one always replaces the repo's.
  const licence = path.join(dir, 'keystone.licence');
  if (existsSync(licence)) copyFileSync(licence, path.join(repo, 'keystone.licence'));
  const now = createHash('sha256')
    .update(readFileSync(path.join(repo, 'keystone.decisions.json')))
    .digest('hex')
    .slice(0, 12);
  console.log(
    `built ${client} v${version} into ${repo}${now === release.decisions ? ' (decisions match the record)' : ' — decisions differ from the record: rules or packs changed since this delivery'}`,
  );
} else die('Usage: npm run ks -- delivery init | release | build | list');
