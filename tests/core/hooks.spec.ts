import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Git hooks are proven in a throwaway repository, never in this one (keystone-agents learning
// 2026-10-18 #5): commits land on work branches only.
const scratch = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keystone-hooks-'));
  const git = (...args: string[]) =>
    spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd: dir,
      encoding: 'utf8',
    });
  git('init', '-q', '-b', 'main');
  git('config', 'core.hooksPath', path.join(PROJECT_ROOT, '.githooks'));
  return { dir, git };
};

test('a commit on dev, stage or main is refused with the reason', async () => {
  const { dir, git } = scratch();
  const refused = ['main', 'dev', 'stage'].map((b) => {
    git('checkout', '-q', '-B', b);
    fs.writeFileSync(path.join(dir, `${b}.txt`), b);
    git('add', '.');
    const r = git('commit', '-q', '-m', `chore: ${b}`);
    return [b, r.status, r.stderr.trim()];
  });
  expect(refused).toEqual(
    ['main', 'dev', 'stage'].map((b) => [
      b,
      1,
      `pre-commit: refusing a commit on ${b}; create a branch (<kind>/<card>-<slug>) and commit there`,
    ]),
  );
  expect(git('rev-list', '--all').stdout).toBe('');
});

test('a commit on a work branch goes through', async () => {
  const { dir, git } = scratch();
  git('checkout', '-q', '-b', 'feat/1-thing');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'a');
  git('add', '.');
  expect(git('commit', '-q', '-m', 'feat: a thing (#1)').status).toBe(0);
  expect(git('log', '--format=%s').stdout.trim()).toBe('feat: a thing (#1)');
});
