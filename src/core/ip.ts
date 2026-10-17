import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { FrameworkError } from './errors';

/**
 * Sealed IP data (ADR 0022): the licensed runtime carries Keystone's rule base and catalogue data as
 * one sealed file read only through this module — no readable rule or catalogue files ship to a
 * client. Sealing is a deterrent layer under the licence and the contract (ADR 0016): code on a
 * client machine can be inspected, so the claim is "protected", never "cannot be read".
 *
 * Format: 'KSIP1' | iv (12) | auth tag (16) | AES-256-GCM(deflate(JSON)).
 */
const MAGIC = Buffer.from('KSIP1');
const SALT = 'keystone-ip-v1';

/** Where the runtime build writes the sealed file: the package root, beside core/. */
export const SEALED_IP_FILE = path.join(__dirname, '../ip.sealed');

/** The sealed IP: rule files by name, catalogue files by name. */
export interface SealedIp {
  rules: Record<string, unknown>;
  catalogue: Record<string, unknown>;
}

const key = (version: string): Buffer => crypto.scryptSync(`${SALT}:${version}`, SALT, 32);

/** Seals the IP data for one runtime version (used by the runtime build). */
export function sealIp(data: SealedIp, version: string): Buffer {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(version), iv);
  const body = Buffer.concat([cipher.update(zlib.deflateRawSync(JSON.stringify(data))), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}

/** Opens sealed IP data; a tampered or foreign file fails loudly. */
export function openIp(sealed: Buffer, version: string): SealedIp {
  if (!sealed.subarray(0, MAGIC.length).equals(MAGIC))
    throw new FrameworkError('The sealed Keystone data is not recognised', 'IP_SEALED_INVALID');
  const at = MAGIC.length;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(version), sealed.subarray(at, at + 12));
    decipher.setAuthTag(sealed.subarray(at + 12, at + 28));
    const plain = Buffer.concat([decipher.update(sealed.subarray(at + 28)), decipher.final()]);
    return JSON.parse(zlib.inflateRawSync(plain).toString('utf8')) as SealedIp;
  } catch {
    throw new FrameworkError(
      'The sealed Keystone data does not match this runtime version; reinstall @keystone/runtime',
      'IP_SEALED_INVALID',
    );
  }
}

let cached: SealedIp | null | undefined;

/** The bundled IP of the installed runtime, or null when running from the Keystone source. */
export function bundledIp(): SealedIp | null {
  if (cached !== undefined) return cached;
  if (!fs.existsSync(SEALED_IP_FILE)) return (cached = null);
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')) as {
    version: string;
  };
  return (cached = openIp(fs.readFileSync(SEALED_IP_FILE), manifest.version));
}
