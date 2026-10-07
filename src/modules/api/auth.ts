type Secret = string | (() => string | Promise<string>);

const resolve = async (secret: Secret): Promise<string> => (typeof secret === 'function' ? secret() : secret);

/** Pluggable authentication. Implement this for OAuth, signed requests, etc. */
export interface AuthStrategy {
  readonly name: string;
  headers(): Promise<Record<string, string>>;
}

export const noAuth = (): AuthStrategy => ({ name: 'none', headers: async () => ({}) });

export const bearerToken = (token: Secret): AuthStrategy => ({
  name: 'bearer',
  headers: async () => ({ Authorization: `Bearer ${await resolve(token)}` }),
});

export const apiKey = (header: string, key: Secret): AuthStrategy => ({
  name: 'api-key',
  headers: async () => ({ [header]: await resolve(key) }),
});

export const basicAuth = (username: string, password: Secret): AuthStrategy => ({
  name: 'basic',
  headers: async () => ({
    Authorization: `Basic ${Buffer.from(`${username}:${await resolve(password)}`).toString('base64')}`,
  }),
});
