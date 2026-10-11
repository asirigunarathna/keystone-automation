import { createPublicKey, verify } from 'node:crypto';
import { satisfies } from './lifecycle/semver';

/**
 * Client licences (ADR 0016, #378): a signed, offline entitlement to run the Keystone library.
 *   keystone-licence-v1.<base64url(payload)>.<base64url(Ed25519 signature)>
 * Verified with embedded public keys, no network and no telemetry (ADR 0011). Pure and
 * deterministic: the same licence, keys, version and date always give the same verdict.
 */
export const LICENCE_PREFIX = 'keystone-licence-v1';
export const LICENCE_WARN_DAYS = 30;
export const LICENCE_GRACE_DAYS = 14;

export interface LicencePayload {
  v: 1;
  /** Signing key id, matching a public key embedded in the build. */
  kid: string;
  client: string;
  /** Library versions the client may run, for example ^0.6.0. */
  range: string;
  /** YYYY-MM-DD. */
  issued: string;
  /** YYYY-MM-DD: the last valid day. */
  expires: string;
}

export type LicenceState = 'valid' | 'expiring' | 'grace' | 'refused';

export interface LicenceVerdict {
  state: LicenceState;
  client?: string;
  expires?: string;
  /** Days until expiry (negative once expired). */
  daysLeft?: number;
  /** Why it warns or is refused; never contains the licence itself. */
  reason?: string;
}

const b64url = (buf: Buffer) => buf.toString('base64url');
const DAY = 86_400_000;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** The text a licence signs: prefix and payload, so a signature never covers another format. */
export const licenceSigningInput = (payloadPart: string): string => `${LICENCE_PREFIX}.${payloadPart}`;

/** Encodes a payload and a detached signature into licence text (used by the issuing tool). */
export function encodeLicence(payload: LicencePayload, sign: (input: Buffer) => Buffer): string {
  const payloadPart = b64url(Buffer.from(JSON.stringify(payload)));
  const signature = sign(Buffer.from(licenceSigningInput(payloadPart)));
  return `${LICENCE_PREFIX}.${payloadPart}.${b64url(signature)}`;
}

/**
 * Verdict for a licence: valid, expiring (warn), grace (warn, still runs) or refused.
 * @param publicKeys key id → Ed25519 public key (PEM)
 */
export function verifyLicence(
  text: string | undefined,
  { publicKeys, version, today }: { publicKeys: Record<string, string>; version: string; today: string },
): LicenceVerdict {
  const refuse = (reason: string, p?: Partial<LicencePayload>): LicenceVerdict => ({
    state: 'refused',
    client: p?.client,
    expires: p?.expires,
    reason,
  });
  if (!text?.trim()) return refuse('no licence: add keystone.licence or set KEYSTONE_LICENCE');
  const parts = text.trim().split('.');
  if (parts.length !== 3 || parts[0] !== LICENCE_PREFIX) return refuse('not a Keystone licence');
  const [, payloadPart = '', sigPart = ''] = parts;

  let payload: LicencePayload;
  try {
    payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as LicencePayload;
  } catch {
    return refuse('unreadable licence');
  }
  if (
    payload.v !== 1 ||
    !payload.client ||
    !payload.range ||
    !isDate(payload.expires) ||
    !isDate(payload.issued)
  )
    return refuse('malformed licence', payload);

  const key = publicKeys[payload.kid];
  if (!key) return refuse(`licence signed with an unknown key (${payload.kid})`, payload);
  const signed = verify(
    null,
    Buffer.from(licenceSigningInput(payloadPart)),
    createPublicKey(key),
    Buffer.from(sigPart, 'base64url'),
  );
  if (!signed) return refuse('licence signature does not verify', payload);
  if (!satisfies(version, payload.range))
    return refuse(`library ${version} is outside the licensed range ${payload.range}`, payload);
  if (payload.issued > today) return refuse(`licence is not valid before ${payload.issued}`, payload);

  const daysLeft = Math.round((Date.parse(payload.expires) - Date.parse(today)) / DAY);
  const base = { client: payload.client, expires: payload.expires, daysLeft };
  if (daysLeft < -LICENCE_GRACE_DAYS)
    return { ...base, state: 'refused', reason: `licence expired on ${payload.expires}` };
  if (daysLeft < 0)
    return {
      ...base,
      state: 'grace',
      reason: `licence expired on ${payload.expires}; runs stop after ${LICENCE_GRACE_DAYS} days of grace`,
    };
  if (daysLeft <= LICENCE_WARN_DAYS)
    return { ...base, state: 'expiring', reason: `licence expires on ${payload.expires}` };
  return { ...base, state: 'valid' };
}
