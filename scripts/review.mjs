/**
 * Keystone review (#555): reviews a pull request against the review rules and tags the
 * capabilities it touches.
 *
 *   npm run review -- <pr>            print the review
 *   npm run review -- <pr> --post     post it as one comment (updated in place) and add capability labels
 *
 * Runs locally and in CI (.github/workflows/review.yml); deterministic (ADR 0011).
 */
import { execFileSync } from 'node:child_process';
import { tool } from './lib/bin.mjs';
import { capabilitiesOf, review, reviewComment } from './lib/review-rules.mjs';

const [number] = process.argv.slice(2);
const post = process.argv.includes('--post');
const repo = process.env.GITHUB_REPOSITORY ?? 'asirigunarathna/keystone-automation';
if (!/^\d+$/.test(number ?? '')) {
  console.error('Usage: npm run review -- <pull request number> [--post]');
  process.exit(1);
}
const gh = (args, input) =>
  execFileSync(tool('gh'), args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    input,
    stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'],
  });
const api = (route) => JSON.parse(gh(['api', route]));

const pull = api(`repos/${repo}/pulls/${number}`);
const files = [];
for (let page = 1; page <= 10; page++) {
  const batch = api(`repos/${repo}/pulls/${number}/files?per_page=100&page=${page}`);
  files.push(...batch);
  if (batch.length < 100) break;
}
const findings = review({ title: pull.title, body: pull.body, files });
const capabilities = capabilitiesOf(files);
const body = reviewComment(findings, capabilities);
console.log(body);

if (post) {
  // One comment per pull request, updated in place on every push.
  const existing = api(`repos/${repo}/issues/${number}/comments?per_page=100`).find((c) =>
    c.body.startsWith('### Keystone review'),
  );
  const payload = JSON.stringify({ body });
  if (existing)
    gh(['api', '-X', 'PATCH', `repos/${repo}/issues/comments/${existing.id}`, '--input', '-'], payload);
  else gh(['api', '-X', 'POST', `repos/${repo}/issues/${number}/comments`, '--input', '-'], payload);
  const known = new Set(api(`repos/${repo}/labels?per_page=100`).map((l) => l.name));
  for (const label of capabilities.filter((c) => !known.has(c)))
    gh([
      'api',
      '-X',
      'POST',
      `repos/${repo}/labels`,
      '-f',
      `name=${label}`,
      '-f',
      'color=0f766e',
      '-f',
      'description=Keystone capability touched',
    ]);
  if (capabilities.length)
    gh(
      ['api', '-X', 'POST', `repos/${repo}/issues/${number}/labels`, '--input', '-'],
      JSON.stringify({ labels: capabilities }),
    );
}
if (findings.some((f) => f.severity === 'error')) process.exitCode = 1;
