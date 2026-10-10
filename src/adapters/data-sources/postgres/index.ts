import { defineAdapter, type DataSession } from '@core';
import { connectionUrl, driver, guardStatement, sourcesOf } from '../shared';

const NAME = 'postgres';

interface PgClient {
  connect(): Promise<void>;
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  end(): Promise<void>;
}

/** A session over a connected pg client; read-only at the database too unless writes are allowed. */
export async function postgresSession(client: PgClient, allowWrites: boolean): Promise<DataSession> {
  if (!allowWrites) await client.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
  return {
    async query(statement, params = []) {
      guardStatement(NAME, statement, allowWrites);
      return (await client.query(statement, params)).rows;
    },
    close: () => client.end(),
  };
}

/**
 * PostgreSQL (open source) through the pg driver, which the client installs. Options:
 * sources ({ orders: 'ORDERS_DB_URL' }: source name → secret holding the connection URL),
 * allowWrites (default false). Parameters are $1, $2 …, always bound by the driver.
 */
export const postgres = defineAdapter({
  name: NAME,
  kind: 'data-source',
  version: '1.0.0',
  status: 'experimental',
  description: 'PostgreSQL checks (open source, pg driver): parameterised, read-only by default.',
  create: ({ options, secrets }) => {
    const sources = sourcesOf(NAME, options);
    return {
      sources: Object.keys(sources),
      async open(source) {
        const pg = await driver<{
          default?: { Client: new (c: object) => PgClient };
          Client?: new (c: object) => PgClient;
        }>(NAME, 'pg');
        const Client = (pg.Client ?? pg.default?.Client)!;
        const client = new Client({
          connectionString: await connectionUrl(NAME, secrets, sources[source]!),
          statement_timeout: 15_000,
        });
        await client.connect();
        return postgresSession(client, options.allowWrites === true);
      },
    };
  },
});
