import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Git hooks are proven in a throwaway repository, never in this one (I-014, I-039): git exports
// GIT_DIR and friends to hooks, and an inherited GIT_DIR sends every git command to that repository
// whatever the working directory — run from the pre-push gate, this test once rewrote the real
// repository's branches. So git here gets an environment without any GIT_* variable and -C <scratch>.
const isolated = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv =>
  Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('GIT_')));
const scratch = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keystone-hooks-'));
  const git = (...args: string[]) =>
    spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: isolated(process.env),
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

/** Runs fn with these variables set, then restores the environment exactly as it was. */
function withEnv(vars: Record<string, string>, fn: () => void): void {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  try {
    fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('the scratch repository stays isolated even when a hook exported GIT_DIR (I-039)', async () => {
  // A decoy stands in for the real repository a hook would point at.
  const decoy = fs.mkdtempSync(path.join(os.tmpdir(), 'keystone-decoy-'));
  const plain = { ...isolated(process.env) };
  spawnSync('git', ['-C', decoy, 'init', '-q', '-b', 'dev'], { env: plain });
  spawnSync(
    'git',
    [
      '-C',
      decoy,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.com',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'base',
    ],
    { env: plain },
  );
  // Every ref and HEAD of the decoy: a leaked command moves one of them.
  const state = () =>
    ['for-each-ref', 'symbolic-ref HEAD']
      .map((c) => spawnSync('git', ['-C', decoy, ...c.split(' ')], { encoding: 'utf8', env: plain }).stdout)
      .join('');
  const before = state();
  withEnv({ GIT_DIR: path.join(decoy, '.git'), GIT_WORK_TREE: decoy }, () => {
    const { dir, git } = scratch();
    git('checkout', '-q', '-b', 'feat/2-isolation');
    fs.writeFileSync(path.join(dir, 'x.txt'), 'x');
    git('add', '.');
    git('commit', '-q', '-m', 'chore: x');
  });
  expect(state()).toBe(before);
  expect(
    spawnSync('git', ['-C', decoy, 'config', '--get', 'core.bare'], {
      encoding: 'utf8',
      env: plain,
    }).stdout.trim(),
  ).toBe('false');
});
