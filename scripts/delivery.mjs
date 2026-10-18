/**
 * Versioned client deliveries (#364, ADR 0015): what each client received, as a reproducible
 * release candidate in the Keystone repo. Client-written tests never come here.
 *
 *   npm run ks -- delivery init    --client <c> --profile <profile.json>
 *   npm run ks -- delivery release --client <c> --version <x.y.z> --notes "<what changed>" [--no-tag]
 *   npm run ks -- delivery build   --client <c> --version <x.y.z> --repo <dir>
 *   npm run ks -- delivery list
 *   npm run ks -- delivery refresh --client <c> --version <x.y.z> --remote <owner/repo> [--runner local|hosted] [--checkout <dir>]
 *   npm run ks -- delivery refresh --client <c> --version <x.y.z> --remote <owner/repo> --finish [--checkout <dir>]
 *
 * refresh (#663, docs/demo-releases.md): before a release is tested on a client demo, every branch of
 * the demo repository is archived as a tag (verified against the remote before anything is removed),
 * open pull requests are closed with a link to their tag, other branches are deleted, the Actions
 * caches are purged, and the release is installed from zero: Keystone at tag v<keystone> generates the
 * client from its recorded profile into a fresh clone, on install/v<x.y.z>, as a pull request to main.
 * --finish, after that pull request is merged, tags v<x.y.z>, publishes the release and replaces the
 * local checkout with a fresh clone (the old one is kept beside it, renamed).
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { nodeBin, npmCli, tool } from './lib/bin.mjs';
import { archiveTags, installBranch, previousRelease, releaseTag } from './lib/refresh.mjs';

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
    ...(existsSync(path.join(dir, 'stories.json')) ? ['--stories', path.join(dir, 'stories.json')] : []),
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
} else if (sub === 'refresh') {
  const [version, remote] = [opt('version'), opt('remote')];
  if (!client || !version || !remote)
    die(
      'Usage: npm run ks -- delivery refresh --client <c> --version <x.y.z> --remote <owner/repo> [--finish] [--checkout <dir>]',
    );
  const record = JSON.parse(readFileSync(recordFile, 'utf8'));
  const release = record.releases.find((r) => r.version === version);
  if (!release) die(`No delivery v${version} for ${client}: run delivery release first`);
  // stderr is captured: an expected refusal (an archive tag that already exists) is verified, not shown.
  const gh = (...a) =>
    execFileSync(tool('gh'), a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const api = (url, ...a) => JSON.parse(gh('api', url, ...a) || 'null');
  const git = (cwd, ...a) => execFileSync(tool('git'), a, { cwd, encoding: 'utf8' }).trim();
  const checkout = opt('checkout') && path.resolve(opt('checkout'));
  const freshCheckout = (label) => {
    if (!checkout) return;
    // Zero cache locally too: a fresh clone; the previous checkout is kept beside it, renamed.
    if (existsSync(checkout)) renameSync(checkout, `${checkout}.archived-${label}-${Date.now()}`);
    gh('repo', 'clone', remote, checkout, '--', '--quiet');
    console.log(`fresh checkout: ${checkout}`);
  };

  if (argv.includes('--finish')) {
    const merged = api(
      `repos/${remote}/pulls?state=closed&head=${remote.split('/')[0]}:${installBranch(version)}`,
    ).find((p) => p.merged_at);
    if (!merged) die(`${installBranch(version)} is not merged into main yet`);
    const main = api(`repos/${remote}/branches/main`).commit.sha;
    gh(
      'api',
      '-X',
      'POST',
      `repos/${remote}/git/refs`,
      '-f',
      `ref=refs/tags/${releaseTag(version)}`,
      '-f',
      `sha=${main}`,
    );
    gh(
      'release',
      'create',
      releaseTag(version),
      '--repo',
      remote,
      '--title',
      `${client} on Keystone ${release.keystone}`,
      '--notes',
      `Installed from zero from the recorded profile (pull request #${merged.number}).\n\n${release.notes}`,
    );
    console.log(`tagged ${releaseTag(version)} at ${main.slice(0, 7)} and published the release`);
    freshCheckout(`pre-v${version}`);
    process.exit(0);
  }

  // 1. Archive: every branch as a tag, verified before anything is removed.
  const prev = previousRelease(api(`repos/${remote}/tags?per_page=100`).map((t) => t.name));
  const branches = api(`repos/${remote}/branches?per_page=100`).map((b) => ({
    name: b.name,
    sha: b.commit.sha,
  }));
  const plan = archiveTags(
    prev,
    branches.map((b) => b.name),
  );
  for (const p of plan) {
    const sha = branches.find((b) => b.name === p.branch).sha;
    let refused = '';
    try {
      gh('api', '-X', 'POST', `repos/${remote}/git/refs`, '-f', `ref=refs/tags/${p.tag}`, '-f', `sha=${sha}`);
    } catch (e) {
      // Already archived by an earlier, interrupted refresh: verified below; any other refusal is named.
      refused = String(e.stdout || e.message).trim();
    }
    let got = '';
    try {
      got = api(`repos/${remote}/git/ref/tags/${p.tag}`).object.sha;
    } catch {
      die(`archive tag ${p.tag} could not be created (${refused}): stopped, nothing removed`);
    }
    if (got !== sha)
      die(
        `archive tag ${p.tag} points at ${got.slice(0, 7)}, branch ${p.branch} at ${sha.slice(0, 7)}: stopped, nothing removed`,
      );
    console.log(`archived ${p.branch} → ${p.tag} (${sha.slice(0, 7)})`);
  }
  // 2. Retire: open pull requests closed with their tag; branches other than main deleted.
  for (const pr of api(`repos/${remote}/pulls?state=open&per_page=100`)) {
    const tag = plan.find((p) => p.branch === pr.head.ref)?.tag ?? plan.find((p) => !p.remove).tag;
    gh(
      'api',
      '-X',
      'POST',
      `repos/${remote}/issues/${pr.number}/comments`,
      '-f',
      `body=Closed by the release refresh to v${version}: the demo is installed again from zero. This branch is preserved as tag \`${tag}\`.`,
    );
    gh('api', '-X', 'PATCH', `repos/${remote}/pulls/${pr.number}`, '-f', 'state=closed');
    console.log(`closed #${pr.number} → ${tag}`);
  }
  for (const p of plan.filter((x) => x.remove)) {
    gh('api', '-X', 'DELETE', `repos/${remote}/git/refs/heads/${p.branch}`);
    console.log(`deleted branch ${p.branch} (kept as ${p.tag})`);
  }
  // 3. Zero cache: the repository's Actions caches.
  const caches = api(`repos/${remote}/actions/caches?per_page=100`)?.actions_caches ?? [];
  for (const c of caches) gh('api', '-X', 'DELETE', `repos/${remote}/actions/caches/${c.id}`);
  console.log(`purged ${caches.length} Actions cache(s)`);
  // The install's first CI run must land on this Mac's runners, so the variable is set before the
  // pull request exists (--runner hosted keeps GitHub's runners).
  gh('variable', 'set', 'KEYSTONE_RUNNER', '--repo', remote, '--body', opt('runner') ?? 'local');
  // 4. Install from zero: Keystone at the release's tag, its own generator, an empty npm cache.
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'keystone-refresh-'));
  const ks = path.join(tmp, 'keystone');
  git(root, 'worktree', 'add', '--detach', '--quiet', ks, `v${release.keystone}`);
  // A failure inside throws, so the temporary worktree and directory are always removed (I-047).
  const stop = (msg) => {
    throw new Error(msg);
  };
  let failure = null;
  try {
    // An empty npm cache, and npm named for older releases whose generator looks only beside Node.
    // The generated .npmrc reads the registry token as KEYSTONE_PACKAGES_TOKEN.
    const env = {
      ...process.env,
      npm_config_cache: path.join(tmp, 'npm-cache'),
      npm_execpath: npmCli(),
      KEYSTONE_PACKAGES_TOKEN: process.env.KEYSTONE_PACKAGES_TOKEN ?? process.env.NODE_AUTH_TOKEN ?? '',
    };
    const ci = spawnSync(tool('npm'), ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], {
      cwd: ks,
      env,
      encoding: 'utf8',
    });
    if (ci.status !== 0) stop(`npm ci for Keystone v${release.keystone} failed:\n${ci.stderr}`);
    const repo = path.join(tmp, 'repo');
    gh('repo', 'clone', remote, repo, '--', '--quiet');
    git(repo, 'switch', '--quiet', '-c', installBranch(version));
    if (git(repo, 'ls-files')) git(repo, 'rm', '-rq', '.');
    const profile = path.join(dir, 'profile.json');
    const res = spawnSync(
      nodeBin,
      [
        path.join(ks, 'scripts/generate-client.mjs'),
        '--profile',
        profile,
        '--repo',
        repo,
        '--runtime',
        release.runtime,
        '--lock',
        // The client's approved stories (#670), when recorded and the release's generator takes them.
        ...(existsSync(path.join(dir, 'stories.json')) &&
        readFileSync(path.join(ks, 'scripts/generate-client.mjs'), 'utf8').includes("opt('stories')")
          ? ['--stories', path.join(dir, 'stories.json')]
          : []),
      ],
      {
        cwd: ks,
        env,
        encoding: 'utf8',
      },
    );
    if (res.status !== 0) stop(`generation with Keystone v${release.keystone} failed:\n${res.stderr}`);
    // CI installs with npm ci: an install without its lockfile would fail its first run, so it stops here.
    if (!existsSync(path.join(repo, 'package-lock.json')))
      stop(
        `no package-lock.json: the registry refused the lock step (set KEYSTONE_PACKAGES_TOKEN)\n${res.stderr.trim()}`,
      );
    const licence = path.join(dir, 'keystone.licence');
    if (existsSync(licence)) copyFileSync(licence, path.join(repo, 'keystone.licence'));
    writeFileSync(
      path.join(repo, 'RELEASE.md'),
      `# ${client} on Keystone ${release.keystone}\n\nInstalled from zero on ${new Date().toISOString().slice(0, 10)} from the recorded profile (delivery v${version}, runtime \`${release.runtime}\`). ${prev ? `The previous demo is tag \`archive/v${prev}/main\`.` : 'First release of this demo.'}\n\nBranching: \`main\` is this release's demo; work happens on \`feat/<card>-<slug>\` by pull request; the next release replaces the tree from \`install/v<x.y.z>\` after \`main\` is tagged \`archive/v${version}/main\`. Tags \`v<x.y.z>\` mark each install.\n\n${release.notes}\n`,
    );
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', `feat: install ${client} on Keystone ${release.keystone} from zero`);
    git(repo, 'push', '-q', '-u', 'origin', installBranch(version));
    const url = gh(
      'pr',
      'create',
      '--repo',
      remote,
      '--base',
      'main',
      '--head',
      installBranch(version),
      '--title',
      `Install ${client} on Keystone ${release.keystone} from zero (v${version})`,
      '--body',
      `Release refresh (Keystone #663). ${prev ? `Previous demo archived as \`archive/v${prev}/main\`` : 'First release'}; branches archived and removed; ${caches.length} Actions cache(s) purged; generated by Keystone v${release.keystone} from the recorded profile with an empty npm cache.\n\nAfter merge: \`npm run ks -- delivery refresh --client ${client} --version ${version} --remote ${remote} --finish\`.`,
    );
    console.log(`install pull request: ${url}`);
  } catch (e) {
    failure = e.message;
  } finally {
    git(root, 'worktree', 'remove', '--force', ks);
    rmSync(tmp, { recursive: true, force: true });
  }
  if (failure) die(failure);
} else die('Usage: npm run ks -- delivery init | release | build | list | refresh');
