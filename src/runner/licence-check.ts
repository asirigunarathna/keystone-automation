import fs from 'node:fs';
import path from 'node:path';
import { FrameworkError, PROJECT_ROOT, verifyLicence } from '../core';

/** Written by the locked runtime build (ADR 0016): its version and the licence public keys. */
export interface BuildInfo {
  locked: boolean;
  version: string;
  publicKeys: Record<string, string>;
}

const CHECKED = 'KEYSTONE_LICENCE_CHECKED';

/** The build's licence metadata; absent when running from source (the Keystone repository). */
export function readBuildInfo(file = path.join(__dirname, '..', 'build-info.json')): BuildInfo | undefined {
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as BuildInfo) : undefined;
}

/** The client's licence: KEYSTONE_LICENCE, else keystone.licence at the project root. */
export function readLicence(root = PROJECT_ROOT): string | undefined {
  if (process.env.KEYSTONE_LICENCE) return process.env.KEYSTONE_LICENCE;
  const file = path.join(root, 'keystone.licence');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
}

/**
 * Checks the client licence once per run, before any test is collected (ADR 0016). Refused licences
 * stop the run with a message naming the client, expiry and reason; expiring and grace licences warn.
 * Never prints the licence. A no-op when running from source.
 */
export function enforceLicence(info = readBuildInfo(), today = new Date().toISOString().slice(0, 10)): void {
  if (!info?.locked || process.env[CHECKED]) return;
  const verdict = verifyLicence(readLicence(), { publicKeys: info.publicKeys, version: info.version, today });
  const who = verdict.client ? ` for ${verdict.client}` : '';
  if (verdict.state === 'refused')
    throw new FrameworkError(
      `Keystone licence${who} refused: ${verdict.reason}. Contact your Keystone contact to renew or correct it (ADR 0016).`,
      'LICENCE_REFUSED',
    );
  if (verdict.state !== 'valid') console.warn(`⚠ Keystone licence${who}: ${verdict.reason}.`);
  process.env[CHECKED] = verdict.state;
}
