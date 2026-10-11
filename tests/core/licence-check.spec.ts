import { generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { encodeLicence, FrameworkError } from '../../src/core';
import { enforceLicence, readLicence } from '../../src/runner/licence-check';

const owner = generateKeyPairSync('ed25519');
const info = {
  locked: true,
  version: '0.7.0',
  publicKeys: { k1: owner.publicKey.export({ type: 'spki', format: 'pem' }).toString() },
};
const licence = (expires: string) =>
  encodeLicence({ v: 1, kid: 'k1', client: 'acme', range: '^0.7.0', issued: '2026-10-10', expires }, (i) =>
    sign(null, i, owner.privateKey),
  );

test.describe('licence check at run start (#378)', () => {
  test.beforeEach(() => {
    delete process.env.KEYSTONE_LICENCE_CHECKED;
  });
  test.afterEach(() => {
    delete process.env.KEYSTONE_LICENCE;
    delete process.env.KEYSTONE_LICENCE_CHECKED;
  });

  test('runs from source without a licence', () => {
    expect(() => enforceLicence(undefined)).not.toThrow();
    expect(() => enforceLicence({ ...info, locked: false })).not.toThrow();
  });

  test('a locked build refuses a missing or expired licence, naming why but never the licence', () => {
    try {
      enforceLicence(info, '2026-10-10');
      throw new Error('expected LICENCE_REFUSED');
    } catch (e) {
      expect((e as FrameworkError).code).toBe('LICENCE_REFUSED');
    }
    process.env.KEYSTONE_LICENCE = licence('2026-12-31');
    try {
      enforceLicence(info, '2027-02-01');
      throw new Error('expected LICENCE_REFUSED');
    } catch (e) {
      expect((e as Error).message).toContain('for acme refused: licence expired on 2026-12-31');
      expect((e as Error).message).not.toContain(process.env.KEYSTONE_LICENCE.split('.')[2]);
    }
  });

  test('a valid licence runs, and is checked once per run', () => {
    process.env.KEYSTONE_LICENCE = licence('2027-10-09');
    enforceLicence(info, '2026-11-01');
    expect(process.env.KEYSTONE_LICENCE_CHECKED).toBe('valid');
    delete process.env.KEYSTONE_LICENCE; // a second call in the same run is skipped
    expect(() => enforceLicence(info, '2026-11-01')).not.toThrow();
  });

  test('the committed keystone.licence is read when no override is set', ({}, testInfo) => {
    const root = testInfo.outputPath('client');
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, 'keystone.licence'), 'keystone-licence-v1.x.y\n');
    expect(readLicence(root)).toBe('keystone-licence-v1.x.y\n');
  });
});
