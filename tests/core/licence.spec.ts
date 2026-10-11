import { generateKeyPairSync, sign } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { encodeLicence, type LicencePayload, verifyLicence } from '../../src/core';

// Keys are generated per run: no key material is ever committed (ADR 0016).
const owner = generateKeyPairSync('ed25519');
const stranger = generateKeyPairSync('ed25519');
const publicKeys = { k1: owner.publicKey.export({ type: 'spki', format: 'pem' }).toString() };
const payload: LicencePayload = {
  v: 1,
  kid: 'k1',
  client: 'acme',
  range: '^0.6.0',
  issued: '2026-10-10',
  expires: '2027-10-09',
};
const issue = (p: Partial<LicencePayload> = {}, key = owner.privateKey) =>
  encodeLicence({ ...payload, ...p }, (input) => sign(null, input, key));
const check = (text: string | undefined, today = '2027-01-01', version = '0.6.2') =>
  verifyLicence(text, { publicKeys, version, today });

test.describe('client licences (#378, ADR 0016)', () => {
  test('a licence for this client, version and date is valid', () => {
    expect(check(issue())).toMatchObject({ state: 'valid', client: 'acme', expires: '2027-10-09' });
  });

  test('warns 30 days ahead, runs on in a 14-day grace, then refuses', () => {
    expect(check(issue(), '2027-09-15')).toMatchObject({ state: 'expiring', daysLeft: 24 });
    expect(check(issue(), '2027-10-15')).toMatchObject({ state: 'grace', daysLeft: -6 });
    expect(check(issue(), '2027-10-30')).toMatchObject({
      state: 'refused',
      reason: 'licence expired on 2027-10-09',
    });
  });

  test('refuses forged, tampered, foreign-key, out-of-range and missing licences', () => {
    expect(check(issue({}, stranger.privateKey)).reason).toBe('licence signature does not verify');
    const [prefix, , sig] = issue().split('.');
    const forged = Buffer.from(
      JSON.stringify({ ...payload, client: 'evil', expires: '2099-01-01' }),
    ).toString('base64url');
    expect(check(`${prefix}.${forged}.${sig}`).state).toBe('refused');
    expect(check(issue({ kid: 'k9' })).reason).toBe('licence signed with an unknown key (k9)');
    expect(check(issue(), '2027-01-01', '0.7.0').reason).toBe(
      'library 0.7.0 is outside the licensed range ^0.6.0',
    );
    expect(check(undefined).reason).toContain('no licence');
    expect(check('hello').reason).toBe('not a Keystone licence');
  });

  test('a verdict never contains the licence', () => {
    const text = issue();
    expect(JSON.stringify(check(text, '2028-01-01'))).not.toContain(text.split('.')[2]);
  });
});
