import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Delivery records are IP tooling: present in the Keystone repo, absent in client frameworks.
const script = path.join(PROJECT_ROOT, 'scripts/delivery.mjs');
test.skip(!fs.existsSync(script), 'delivery records live in the Keystone repo only');

test('client deliveries are versioned, refuse going backwards and rebuild reproducibly (#364)', ({}, t) => {
  const deliveries = t.outputPath('deliveries');
  const ks = (...args: string[]) =>
    spawnSync('node', [script, ...args, '--deliveries', deliveries], { encoding: 'utf8' });
  const profile = path.join(PROJECT_ROOT, 'catalogue/profile.example.json');
  expect(ks('init', '--client', 'acme', '--profile', profile).status).toBe(0);
  expect(
    ks('release', '--client', 'acme', '--version', '1.0.0', '--notes', 'First delivery', '--no-tag').status,
  ).toBe(0);
  expect(
    ks('release', '--client', 'acme', '--version', '0.9.0', '--notes', 'older', '--no-tag').stderr,
  ).toContain('must be newer than v1.0.0');

  const record = JSON.parse(fs.readFileSync(path.join(deliveries, 'acme/delivery.json'), 'utf8'));
  expect(record.releases[0]).toMatchObject({ version: '1.0.0', notes: 'First delivery' });
  // #414: clients install the library through its registry alias, never a bare @keystone/runtime range.
  expect(record.releases[0].runtime).toMatch(/^npm:@[^/]+\/keystone-runtime@\^\d+\.\d+\.\d+$/);
  expect(record.releases[0].packs).toContain('web-journeys');
  expect(fs.readFileSync(path.join(deliveries, 'acme/CHANGELOG.md'), 'utf8')).toContain('## v1.0.0');

  // #378: the recorded client licence ships with every build, replacing an older one.
  fs.writeFileSync(path.join(deliveries, 'acme/keystone.licence'), 'keystone-licence-v1.recorded.sig\n');
  fs.mkdirSync(t.outputPath('repo'), { recursive: true });
  fs.writeFileSync(t.outputPath('repo/keystone.licence'), 'keystone-licence-v1.old.sig\n');
  const build = ks(
    'build',
    '--client',
    'acme',
    '--version',
    '1.0.0',
    '--repo',
    t.outputPath('repo'),
    '--no-lock',
  );
  expect(build.stdout).toContain('decisions match the record');
  expect(fs.readFileSync(t.outputPath('repo/keystone.licence'), 'utf8')).toBe(
    'keystone-licence-v1.recorded.sig\n',
  );
  expect(
    JSON.parse(fs.readFileSync(t.outputPath('repo/package.json'), 'utf8')).devDependencies[
      '@keystone/runtime'
    ],
  ).toBe(record.releases[0].runtime);
});
