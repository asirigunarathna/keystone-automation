import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Delivery tooling is IP: present in the Keystone repo, absent in client exports.
const lib = path.join(PROJECT_ROOT, 'scripts/lib/refresh.mjs');
test.skip(!fs.existsSync(lib), 'delivery tooling is not shipped in client exports');

test.describe('demo refresh per release (#663)', () => {
  test('the previous release is the newest v<x.y.z> tag; archive tags never count', async () => {
    const { previousRelease } = await import(pathToFileURL(lib).href);
    expect(previousRelease([])).toBeNull();
    expect(previousRelease(['archive/v0.9.3/main', 'archive/initial-2026-10-18/main'])).toBeNull();
    expect(previousRelease(['v0.9.3', 'v0.10.0', 'v0.9.10', 'archive/v0.11.0'])).toBe('0.10.0');
  });

  test('every branch gets its archive tag at one level (a ref cannot be a name and a folder); only main is kept', async () => {
    const { archiveTags, installBranch, releaseTag } = await import(pathToFileURL(lib).href);
    expect(archiveTags('0.9.3', ['main', 'feat/12-checkout', 'install/v0.9.3'])).toEqual([
      { branch: 'main', tag: 'archive/v0.9.3/main', remove: false },
      { branch: 'feat/12-checkout', tag: 'archive/v0.9.3/feat-12-checkout', remove: true },
      { branch: 'install/v0.9.3', tag: 'archive/v0.9.3/install-v0.9.3', remove: true },
    ]);
    expect(archiveTags(null, ['main'], 'main', '2026-10-18')).toEqual([
      { branch: 'main', tag: 'archive/initial-2026-10-18/main', remove: false },
    ]);
    expect([installBranch('0.10.0'), releaseTag('0.10.0')]).toEqual(['install/v0.10.0', 'v0.10.0']);
  });
});
