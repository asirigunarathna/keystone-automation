#!/usr/bin/env node
// Seeds the local forge from compose/sut.yaml with the approved stories (Keystone #670), after
// `npm run sut:up`: an admin created with a random password nobody keeps, an access token minted by
// Gitea itself, the {{CLIENT}} organisation, its qa repository, the story label and one issue per story
// in requirements/stories.json, in the shape `npx keystone requirements` reads. Idempotent.
// The tracker token for Keystone's gitea-issues adapter goes to the macOS Keychain item
// {{CLIENT}}-forge-tracker, or to the CI environment (masked); never to a file.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

// Tools from the fixed system directories, never PATH (a planted binary earlier on PATH cannot run).
const tool = (name) => {
  const dir = ['/usr/bin', '/bin', '/usr/local/bin', '/opt/homebrew/bin'].find((d) =>
    existsSync(`${d}/${name}`),
  );
  if (!dir)
    throw new Error(`${name} is not installed in /usr/bin, /bin, /usr/local/bin or /opt/homebrew/bin`);
  return `${dir}/${name}`;
};

const API = 'http://localhost:3300/api/v1';
const ORG = '{{CLIENT}}';
const ADMIN = 'keystone-admin';
const gitea = (...args) =>
  execFileSync(
    tool('docker'),
    ['compose', '-f', 'compose/sut.yaml', 'exec', '-T', '-u', 'git', 'forge', 'gitea', ...args],
    {
      encoding: 'utf8',
    },
  ).trim();

if (!gitea('admin', 'user', 'list', '--admin').includes(` ${ADMIN} `))
  gitea(
    'admin',
    'user',
    'create',
    '--admin',
    '--username',
    ADMIN,
    '--email',
    `${ADMIN}@example.test`,
    '--random-password',
    '--must-change-password=false',
  );
const token = (name, scopes) =>
  gitea(
    'admin',
    'user',
    'generate-access-token',
    '--username',
    ADMIN,
    '--token-name',
    `${name}-${Date.now()}`,
    '--scopes',
    scopes,
    '--raw',
  );
const seedToken = token('keystone-seed', 'write:organization,write:repository,write:issue');
const call = async (method, route, body) => {
  const res = await fetch(`${API}${route}`, {
    method,
    headers: { authorization: `token ${seedToken}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok && res.status !== 409 && res.status !== 422)
    throw new Error(`${method} ${route}: ${res.status}`);
  return res.status === 204 ? null : res.json();
};

if ((await fetch(`${API}/orgs/${ORG}`)).status === 404) await call('POST', '/orgs', { username: ORG });
const repo = `/repos/${ORG}/qa`;
if ((await fetch(`${API}${repo}`, { headers: { authorization: `token ${seedToken}` } })).status === 404)
  await call('POST', `/orgs/${ORG}/repos`, {
    name: 'qa',
    description: 'Stories and defects, filed by Keystone',
    has_issues: true,
  });
const labels = await call('GET', `${repo}/labels`);
const story =
  labels.find((l) => l.name === 'story') ??
  (await call('POST', `${repo}/labels`, { name: 'story', color: '#0e8a16' }));
const existing = await call('GET', `${repo}/issues?type=issues&state=all&labels=story&limit=100`);
const { stories } = JSON.parse(readFileSync('requirements/stories.json', 'utf8'));
let created = 0;
for (const s of stories) {
  if (existing.some((i) => i.title === s.title)) continue;
  const body = [
    `Requirement: ${s.id}`,
    '',
    'Acceptance criteria:',
    ...s.criteria.map((c, i) => `- AC-${i + 1}: ${c}`),
  ].join('\n');
  await call('POST', `${repo}/issues`, { title: s.title, body, labels: [story.id] });
  created++;
}

const tracker = token('keystone-tracker', 'write:issue,read:repository');
if (process.env.GITHUB_ENV) {
  console.log(`::add-mask::${tracker}`);
  appendFileSync(process.env.GITHUB_ENV, `GITEA_TOKEN=${tracker}\n`);
} else if (process.platform === 'darwin') {
  // Through security's own prompt on stdin, so the token never appears in a process list.
  execFileSync(tool('security'), ['-i'], {
    input: `add-generic-password -U -s ${ORG}-forge-tracker -a ${ADMIN} -w ${tracker}\n`,
  });
} else console.log('Set GITEA_TOKEN in this shell from a fresh token: the seed does not write it to a file.');
console.log(`forge seeded: ${ORG}/qa with ${stories.length} stories (${created} new)`);
