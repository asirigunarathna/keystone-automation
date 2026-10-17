import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// A rebuild of an unchanged client is a no-op (#608): whatever the team finished, edited or deleted
// stays as it is, and the regenerated files come out byte for byte the same. One check for the whole
// class of "the generator brought something back" defects.
// The example client with k6 chosen for load, so its packs include starter scripts too.
const profileWithK6 = (dir: string) => {
  const profile = JSON.parse(
    fs.readFileSync(path.join(PROJECT_ROOT, 'catalogue/profile.example.json'), 'utf8'),
  );
  profile.constraints = { ...profile.constraints, tools: { performance: 'k6' } };
  const file = path.join(dir, 'profile.json');
  fs.writeFileSync(file, JSON.stringify(profile));
  return file;
};

const generate = (repo: string) =>
  spawnSync(
    process.execPath,
    [
      'scripts/generate-client.mjs',
      '--profile',
      profileWithK6(path.dirname(repo)),
      '--repo',
      repo,
      '--runtime',
      '^9.9.9',
    ],
    { cwd: PROJECT_ROOT, encoding: 'utf8' },
  );

const snapshot = (dir: string): Record<string, string> =>
  Object.fromEntries(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => fs.statSync(path.join(dir, f)).isFile())
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]),
  );

test('rebuilding a client the team has worked on changes nothing', () => {
  const repo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ks-regen-')), 'client');
  try {
    expect(generate(repo).status).toBe(0);
    const files = Object.keys(snapshot(repo));
    const scaffolds = files.filter((f) => f.endsWith('.scaffold.ts'));
    expect(scaffolds.length).toBeGreaterThan(3);
    // The team's work: finish every other scaffold, delete one starter they did not need, edit a doc.
    scaffolds
      .filter((_, i) => i % 2 === 0)
      .forEach((f) =>
        fs.renameSync(path.join(repo, f), path.join(repo, f.replace(/\.scaffold\.ts$/, '.spec.ts'))),
      );
    const starter = files.find((f) => f.startsWith('perf/') && f.endsWith('.js'));
    expect(starter, 'the example client has a load starter').toBeTruthy();
    fs.rmSync(path.join(repo, starter!));
    fs.appendFileSync(path.join(repo, 'README.md'), '\nOur notes.\n');

    const before = snapshot(repo);
    const again = generate(repo);
    expect(again.status, again.stderr).toBe(0);
    expect(snapshot(repo)).toEqual(before);
  } finally {
    fs.rmSync(path.dirname(repo), { recursive: true, force: true });
  }
});
