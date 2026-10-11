import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT, verifyLicence } from '../../src/core';

const tool = path.join(PROJECT_ROOT, 'scripts/licence.mjs');
test.skip(!fs.existsSync(tool), 'licence tool is IP-only');

type Tool = { issueLicence: (payload: object, privateKeyPem: string) => string };

test('licences issued by the owner tool verify in the runtime (#378)', async () => {
  const { issueLicence } = (await import(pathToFileURL(tool).href)) as Tool;
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const text = issueLicence(
    { v: 1, kid: 'k1', client: 'acme', range: '^0.7.0', issued: '2026-10-10', expires: '2027-10-09' },
    privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  );
  const verdict = verifyLicence(text, {
    publicKeys: { k1: publicKey.export({ type: 'spki', format: 'pem' }).toString() },
    version: '0.7.1',
    today: '2026-12-01',
  });
  expect(verdict).toMatchObject({ state: 'valid', client: 'acme' });
});

test('the repository holds public licence keys only (#378)', () => {
  const keys = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'licence/public-keys.json'), 'utf8'));
  for (const pem of Object.values<string>(keys)) {
    expect(pem).toContain('BEGIN PUBLIC KEY');
    expect(pem).not.toContain('PRIVATE');
  }
});

test('the lock ships with 1.0.0, not before and not later (#378, ADR 0016)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
  const major = Number(pkg.version.split('.')[0]);
  expect(pkg.keystoneRuntime.locked === true, `keystoneRuntime.locked for ${pkg.version}`).toBe(major >= 1);
});
