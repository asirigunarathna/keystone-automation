/**
 * Client licences, owner side (ADR 0016, #378). Keystone repository only; never shipped to clients.
 *
 *   npm run licence -- keygen --kid <id> --out <private key file outside the repo>
 *       creates an Ed25519 key pair; the private key (mode 600) never enters the repository, CI or a
 *       client artefact; the public key is added to licence/public-keys.json under <id>
 *   npm run licence -- issue --client <c> --range <semver range> --expires <YYYY-MM-DD> --key <file> [--kid <id>]
 *       prints a licence; the term is the contract end date, at most 12 months from today
 *   npm run licence -- verify (--licence <text> | --file <path>) [--version <x.y.z>] [--today <date>]
 *       prints the verdict against licence/public-keys.json, never the licence
 *
 *   npm run licence -- test-key --dir <dir>   /   test-licence --dir <dir> --client <c> --range <r>
 *       CI only: a throwaway key pair (kid "test") and a 90-day licence signed with it, to exercise a
 *       build made with build:runtime --test-public-key; never used for a published build
 *
 * The format is the one src/core/licence.ts verifies (tests/core/licence-tool.spec.ts proves it).
 */
import { Buffer } from 'node:buffer';
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const KEYS = path.join(root, 'licence/public-keys.json');
export const PREFIX = 'keystone-licence-v1';
const MAX_DAYS = 366;

/** Licence text for a payload, signed with an Ed25519 private key (PEM). */
export function issueLicence(payload, privateKeyPem) {
  const payloadPart = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = sign(null, Buffer.from(`${PREFIX}.${payloadPart}`), createPrivateKey(privateKeyPem));
  return `${PREFIX}.${payloadPart}.${signature.toString('base64url')}`;
}

/** Signature and payload of a licence, against the given public keys; dates are checked by the runtime. */
export function inspectLicence(text, publicKeys) {
  const [prefix, payloadPart = '', sig = ''] = text.trim().split('.');
  if (prefix !== PREFIX) return { ok: false, reason: 'not a Keystone licence' };
  const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  const key = publicKeys[payload.kid];
  if (!key) return { ok: false, payload, reason: `unknown key ${payload.kid}` };
  const ok = verify(
    null,
    Buffer.from(`${PREFIX}.${payloadPart}`),
    createPublicKey(key),
    Buffer.from(sig, 'base64url'),
  );
  return { ok, payload, reason: ok ? undefined : 'signature does not verify' };
}

function main() {
  const [command, ...argv] = process.argv.slice(2);
  const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
  const fail = (m) => {
    console.error(m);
    process.exit(1);
  };
  const keys = existsSync(KEYS) ? JSON.parse(readFileSync(KEYS, 'utf8')) : {};

  if (command === 'keygen') {
    const kid = opt('kid');
    const out = opt('out') && path.resolve(opt('out'));
    if (!kid || !out) fail('Usage: npm run licence -- keygen --kid <id> --out <file outside the repository>');
    if (!path.relative(root, out).startsWith('..'))
      fail('The private key must be written outside the repository.');
    if (existsSync(out) || keys[kid]) fail(`Key ${kid} or ${out} already exists; choose a new key id.`);
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    writeFileSync(out, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    keys[kid] = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    writeFileSync(KEYS, `${JSON.stringify(keys, null, 2)}\n`);
    console.log(
      `licence key ${kid}: private key → ${out} (mode 600; move it to your password manager), public key → licence/public-keys.json`,
    );
    return;
  }
  if (command === 'issue') {
    const [client, range, expires, keyFile] = [opt('client'), opt('range'), opt('expires'), opt('key')];
    if (!client || !range || !/^\d{4}-\d{2}-\d{2}$/.test(expires ?? '') || !keyFile)
      fail(
        'Usage: npm run licence -- issue --client <c> --range <range> --expires <YYYY-MM-DD> --key <file> [--kid <id>]',
      );
    const issued = new Date().toISOString().slice(0, 10);
    if ((Date.parse(expires) - Date.parse(issued)) / 86_400_000 > MAX_DAYS)
      fail(
        'A licence runs at most 12 months: issue it to the contract end date and renew with the contract (ADR 0016).',
      );
    const kid = opt('kid') ?? Object.keys(keys).at(-1);
    if (!kid || !keys[kid]) fail('No public key for this key id in licence/public-keys.json.');
    const text = issueLicence(
      { v: 1, kid, client, range, issued, expires },
      readFileSync(path.resolve(keyFile), 'utf8'),
    );
    if (!inspectLicence(text, keys).ok) fail(`The private key does not match public key ${kid}.`);
    console.log(text);
    return;
  }
  if (command === 'test-key') {
    const dir = opt('dir') && path.resolve(opt('dir'));
    if (!dir) fail('Usage: npm run licence -- test-key --dir <dir>');
    mkdirSync(dir, { recursive: true });
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    writeFileSync(path.join(dir, 'private.pem'), privateKey.export({ type: 'pkcs8', format: 'pem' }), {
      mode: 0o600,
    });
    writeFileSync(path.join(dir, 'public.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
    return;
  }
  if (command === 'test-licence') {
    const [dir, client, range] = [opt('dir'), opt('client'), opt('range')];
    if (!dir || !client || !range)
      fail('Usage: npm run licence -- test-licence --dir <dir> --client <c> --range <r>');
    const today = new Date();
    const expires = new Date(today.getTime() + 90 * 86_400_000).toISOString().slice(0, 10);
    const payload = { v: 1, kid: 'test', client, range, issued: today.toISOString().slice(0, 10), expires };
    console.log(issueLicence(payload, readFileSync(path.join(path.resolve(dir), 'private.pem'), 'utf8')));
    return;
  }
  if (command === 'verify') {
    const text = opt('licence') ?? (opt('file') && readFileSync(path.resolve(opt('file')), 'utf8'));
    if (!text) fail('Usage: npm run licence -- verify (--licence <text> | --file <path>)');
    const { ok, payload, reason } = inspectLicence(text, keys);
    console.log(
      ok
        ? `licence for ${payload.client}: range ${payload.range}, issued ${payload.issued}, expires ${payload.expires}, key ${payload.kid}`
        : `licence refused: ${reason}`,
    );
    if (!ok) process.exit(1);
    return;
  }
  fail('Usage: npm run licence -- keygen | issue | verify (see scripts/licence.mjs)');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
