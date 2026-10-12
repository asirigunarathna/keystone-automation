import { defineAdapter, FrameworkError } from '@core';
import { mappedSecrets, optString, splitRef } from '../shared';

/** Leading and trailing slashes removed, in linear time. */
function trimSlashes(s: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && s[start] === '/') start++;
  while (end > start && s[end - 1] === '/') end--;
  return s.slice(start, end);
}

const NAME = 'hashicorp-vault';
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Vault answers only over TLS, except a dev server on this machine. */
function vaultAddress(raw: string | undefined): URL {
  let url: URL | undefined;
  try {
    url = raw ? new URL(raw) : undefined;
  } catch {
    url = undefined;
  }
  if (!url)
    throw new FrameworkError(
      `Secrets adapter "${NAME}" needs options.address or VAULT_ADDR`,
      'SECRETS_INVALID_OPTIONS',
    );
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL.has(url.hostname)))
    throw new FrameworkError(
      `Secrets adapter "${NAME}" talks to Vault over https only (http is allowed for a local dev server)`,
      'SECRETS_INVALID_OPTIONS',
    );
  return url;
}

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

/**
 * HashiCorp Vault KV secrets engine (v2 by default, v1 with options.kvVersion: 1) over its HTTP API.
 * References are "path#field" (field defaults to "value") under options.mount (default "secret").
 * The token comes from the secrets chain (VAULT_TOKEN): in CI hashicorp/vault-action exchanges the
 * pipeline's OIDC/JWT identity for a short-lived token; locally `vault login`.
 */
export const hashicorpVault = defineAdapter({
  name: NAME,
  kind: 'secrets',
  version: '1.0.0',
  status: 'experimental',
  description: 'HashiCorp Vault KV v1/v2 (path#field) over HTTPS; short-lived tokens from OIDC/JWT in CI.',
  create: ({ options, secrets }) => {
    const address = vaultAddress(optString(options, 'address') ?? process.env.VAULT_ADDR);
    const mount = trimSlashes(optString(options, 'mount') ?? 'secret');
    const kv = options.kvVersion === 1 ? 1 : 2;
    const namespace = optString(options, 'namespace') ?? process.env.VAULT_NAMESPACE;
    const tokenKey = optString(options, 'tokenSecret') ?? 'VAULT_TOKEN';
    const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : 10_000;
    return mappedSecrets(
      NAME,
      options,
      async (ref, key) => {
        const [path, field = 'value'] = splitRef(ref);
        const token = await secrets.get(tokenKey);
        if (!token)
          throw new FrameworkError(
            `Secrets adapter "${NAME}" needs a Vault token in ${tokenKey} to read ${key}`,
            'SECRETS_AUTH_MISSING',
          );
        const url = new URL(
          `v1/${encodePath(mount)}/${kv === 2 ? 'data/' : ''}${encodePath(path)}`,
          address.href.endsWith('/') ? address : `${address.href}/`,
        );
        let res: Response;
        try {
          res = await fetch(url, {
            headers: { 'X-Vault-Token': token, ...(namespace ? { 'X-Vault-Namespace': namespace } : {}) },
            signal: AbortSignal.timeout(timeoutMs),
          });
        } catch (e) {
          throw new FrameworkError(
            `Secrets adapter "${NAME}" could not reach Vault for ${key}: ${e instanceof Error ? e.message : String(e)}`,
            'SECRETS_READ_FAILED',
          );
        }
        if (res.status === 404)
          throw new FrameworkError(
            `Secrets adapter "${NAME}": no secret at ${mount}/${path} for ${key}`,
            'SECRETS_NOT_FOUND',
          );
        if (!res.ok)
          throw new FrameworkError(
            `Secrets adapter "${NAME}" could not read ${key}: Vault answered ${res.status}${res.status === 403 ? ' (check the token policy)' : ''}`,
            'SECRETS_READ_FAILED',
          );
        const body = (await res.json()) as {
          data?: { data?: Record<string, unknown> } & Record<string, unknown>;
        };
        const data = kv === 2 ? body.data?.data : body.data;
        const value = data?.[field];
        if (value === undefined || value === null)
          throw new FrameworkError(
            `Secrets adapter "${NAME}": ${mount}/${path} has no field "${field}" for ${key}`,
            'SECRETS_NOT_FOUND',
          );
        return typeof value === 'string' ? value : JSON.stringify(value);
      },
      (ref) => {
        const [path] = splitRef(ref);
        return !!path && !path.startsWith('/') && !path.split('/').some((s) => s === '..' || s === '.' || !s);
      },
    );
  },
});
