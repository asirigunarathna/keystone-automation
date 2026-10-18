import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Commands run by absolute path, never through PATH (#484, Sonar S4036).
const load = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/bin.mjs')).href)) as {
    nodeBin: string;
    tool: (name: string) => string;
    packageBin: (pkg: string, bin?: string) => string;
    packageArgs: (pkg: string, bin: string, args: string[]) => string[];
    bunBin: (env?: Record<string, string | undefined>, execPath?: string) => string;
    npmCli: (
      env?: Record<string, string | undefined>,
      execPath?: string,
      exists?: (f: string) => boolean,
    ) => string;
  };

test('package CLIs resolve inside node_modules and run on the current Node', async () => {
  const { nodeBin, packageBin, packageArgs } = await load();
  expect(nodeBin).toBe(process.execPath);
  const playwright = packageBin('@playwright/test', 'playwright');
  expect(playwright.startsWith(path.join(PROJECT_ROOT, 'node_modules'))).toBe(true);
  expect(fs.existsSync(playwright)).toBe(true);
  expect(packageArgs('prettier', 'prettier', ['--check', 'x'])).toEqual([
    packageBin('prettier', 'prettier'),
    '--check',
    'x',
  ]);
  expect(() => packageBin('prettier', 'no-such-command')).toThrow('has no "no-such-command" command');
});

test('system tools come only from fixed install directories', async () => {
  const { tool } = await load();
  expect(path.isAbsolute(tool('git'))).toBe(true);
  expect(() => tool('keystone-no-such-tool')).toThrow('is not installed in');
});

test("Bun resolves to the running Bun or Bun's own install, never through PATH", async () => {
  const { bunBin } = await load();
  const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-bun-'));
  try {
    fs.mkdirSync(path.join(fake, 'bin'));
    fs.writeFileSync(path.join(fake, 'bin', 'bun'), '');
    expect(bunBin({ BUN_INSTALL: fake }, '/usr/bin/node')).toBe(path.join(fake, 'bin', 'bun'));
    expect(bunBin({}, '/opt/bun/bin/bun')).toBe('/opt/bun/bin/bun');
  } finally {
    fs.rmSync(fake, { recursive: true, force: true });
  }
});

test('npm is found beside Node, from npm run, or in the system prefix where Homebrew puts it (#663)', async () => {
  const { npmCli } = await load();
  const cellar = '/opt/homebrew/Cellar/node/23.3.0/bin/node';
  const brew = '/opt/homebrew/lib/node_modules/npm/bin/npm-cli.js';
  // Started outside npm run with Homebrew's real node path: npm lives in the prefix, not the Cellar.
  expect(npmCli({}, cellar, (f) => f === brew)).toBe(brew);
  // npm run's own path wins.
  expect(npmCli({ npm_execpath: '/x/npm-cli.js' }, cellar, () => true)).toBe('/x/npm-cli.js');
  // An nvm-style install keeps npm beside node.
  expect(npmCli({}, '/n/bin/node', (f) => f === '/n/lib/node_modules/npm/bin/npm-cli.js')).toBe(
    '/n/lib/node_modules/npm/bin/npm-cli.js',
  );
  expect(() => npmCli({}, cellar, () => false)).toThrow('npm is not installed beside Node');
});
