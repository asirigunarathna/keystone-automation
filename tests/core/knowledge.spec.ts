import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Knowledge and practice intake (#531): sources become recorded, cited proposals; no model called.
const PAGE = `<html><head><title>QAOps in practice</title><script>var x = "<p>hidden</p>";</script></head>
<body><nav>menu</nav><h1>QAOps in practice</h1>
<p>Teams run Cypress and k6 in the pipeline and track the change failure rate every release.</p>
<p>Mob testing sessions with three testers find usability gaps that scripts never reach.</p></body></html>`;
const VIDEO = `<html><head><title>Talk on testing</title></head><body><script>
var ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"/api/timedtext?v=abc\\u0026lang=en"}]}}};
</script></body></html>`;
const CAPTIONS = `<transcript><text start="0">Today we look at golden path platforms for test environments</text><text start="4">and how a golden path keeps every team on the same stack.</text></transcript>`;

async function site() {
  const server = http.createServer((req, res) => {
    const body =
      req.url === '/qaops'
        ? PAGE
        : req.url === '/watch'
          ? VIDEO
          : req.url?.startsWith('/api/timedtext')
            ? CAPTIONS
            : null;
    res.writeHead(body ? 200 : 307, { 'content-type': 'text/html' });
    res.end(body ?? '');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url,
    close: () =>
      new Promise<void>((r) => {
        server.closeAllConnections();
        server.close(() => r());
      }),
  };
}

// Async, so the stand-in site in this process can answer while the intake runs.
const intake = (dir: string, ...args: string[]) =>
  new Promise<{ status: number; stdout: string; stderr: string }>((resolve) =>
    execFile(
      process.execPath,
      [path.join(PROJECT_ROOT, 'scripts/knowledge.mjs'), ...args, '--dir', dir],
      { cwd: PROJECT_ROOT, encoding: 'utf8' },
      (error, stdout, stderr) => resolve({ status: error ? 1 : 0, stdout, stderr }),
    ),
  );
const records = (dir: string) =>
  fs
    .readdirSync(path.join(dir, 'sources'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, 'sources', f), 'utf8')))
    .sort((a, b) => String(a.title).localeCompare(String(b.title), 'en'));

test('captured sources are recorded with cited proposals while failed captures are explicit', async ({}, t) => {
  const web = await site();
  const dir = t.outputPath('knowledge');
  try {
    expect((await intake(dir, 'add', `${web.url}/qaops`)).status).toBe(0);
    expect((await intake(dir, 'add', `${web.url}/watch`, '--kind', 'video')).status).toBe(0);
    const failed = await intake(dir, 'add', `${web.url}/gone`);
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('capture failed; no analysis run');
  } finally {
    await web.close();
  }
  const chat = t.outputPath('session.json');
  fs.writeFileSync(
    chat,
    JSON.stringify({
      messages: [{ role: 'user', content: 'How do we add mob testing and pair testing to our cadence?' }],
    }),
  );
  expect((await intake(dir, 'add', chat, '--title', 'Owner session')).status).toBe(0);

  const [missing, owner, page, talk] = records(dir);
  expect(page).toMatchObject({ kind: 'web', title: 'QAOps in practice' });
  expect(page).toMatchObject({
    captureStatus: 'captured',
    reviewStatus: 'pending',
    disposition: 'pending',
  });
  expect(page.tools.map((x: { name: string }) => x.name)).toEqual(expect.arrayContaining(['Cypress', 'k6']));
  expect(page.kpis.map((x: { name: string }) => x.name)).toContain('Change failure rate');
  // Script text is never captured; a term the book lacks is proposed with a full-sentence excerpt.
  expect(JSON.stringify(page)).not.toContain('hidden');
  expect(page.terms).toContainEqual(expect.objectContaining({ term: 'mob testing', inProductSet: false }));
  expect(page.excerpts[0].text).toContain('Mob testing sessions with three testers');
  expect(talk).toMatchObject({ kind: 'video', title: 'Talk on testing' });
  expect(talk.terms).toContainEqual(expect.objectContaining({ term: 'golden path', count: 2 }));
  expect(owner).toMatchObject({ kind: 'chat', title: 'Owner session' });
  expect(owner.terms.map((x: { term: string }) => x.term)).toEqual(
    expect.arrayContaining(['mob testing', 'pair testing']),
  );
  expect(missing).toMatchObject({
    captureStatus: 'failed',
    reviewStatus: 'pending',
    disposition: 'pending',
    sha256: null,
  });
  expect(missing.error).toMatch(/answered 307/);
  const proposal = fs.readFileSync(
    path.join(
      dir,
      'proposals',
      fs.readdirSync(path.join(dir, 'proposals')).find((f) => f.includes('qaops-in-practice'))!,
    ),
    'utf8',
  );
  expect(proposal).toContain('**mob testing**');
  expect(proposal).toContain(`Source: ${web.url}/qaops`);
  expect(proposal).toContain('Owner disposition: pending');
  expect(proposal).toContain('Lexical matches are search aids only');
  const failedProposal = fs.readFileSync(
    path.join(
      dir,
      'proposals',
      fs.readdirSync(path.join(dir, 'proposals')).find((f) => f.includes('gone'))!,
    ),
    'utf8',
  );
  expect(failedProposal).toContain('Owner disposition: pending');
  expect(failedProposal).toContain('No analysis was run');
  expect((await intake(dir, 'list')).stdout).toContain('QAOps in practice');
});

test('unsupported files are recorded as failed and do not produce a success-shaped proposal', async ({}, t) => {
  const pdf = t.outputPath('slides.pdf');
  fs.writeFileSync(pdf, '%PDF-1.7');
  const run = await intake(t.outputPath('knowledge'), 'add', pdf);
  expect(run.status).toBe(1);
  const [record] = records(t.outputPath('knowledge'));
  expect(record).toMatchObject({
    captureStatus: 'failed',
    reviewStatus: 'pending',
    disposition: 'pending',
    sha256: null,
  });
  expect(record.error).toContain('export the text first');
});
