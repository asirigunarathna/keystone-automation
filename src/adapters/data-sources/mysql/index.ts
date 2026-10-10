import { defineAdapter, type DataSession } from '@core';
import { connectionUrl, driver, guardStatement, sourcesOf } from '../shared';

const NAME = 'mysql';

interface MysqlConnection {
  query(sql: string, params?: unknown[]): Promise<[unknown, unknown]>;
  end(): Promise<void>;
}

/** A session over a mysql2 connection; read-only at the database too unless writes are allowed. */
export async function mysqlSession(conn: MysqlConnection, allowWrites: boolean): Promise<DataSession> {
  if (!allowWrites) await conn.query('SET SESSION TRANSACTION READ ONLY');
  return {
    async query(statement, params = []) {
      guardStatement(NAME, statement, allowWrites);
      const [rows] = await conn.query(statement, params);
      return rows as Record<string, unknown>[];
    },
    close: () => conn.end(),
  };
}

/**
 * MySQL and MariaDB (open source) through mysql2, which the client installs. Options: sources
 * (source name → secret holding a mysql:// URL), allowWrites (default false). Parameters are ?.
 */
export const mysql = defineAdapter({
  name: NAME,
  kind: 'data-source',
  version: '1.0.0',
  status: 'experimental',
  description: 'MySQL and MariaDB checks (open source, mysql2 driver): parameterised, read-only by default.',
  create: ({ options, secrets }) => {
    const sources = sourcesOf(NAME, options);
    return {
      sources: Object.keys(sources),
      async open(source) {
        const m = await driver<{ createConnection: (uri: string) => Promise<MysqlConnection> }>(
          NAME,
          'mysql2/promise',
        );
        const conn = await m.createConnection(await connectionUrl(NAME, secrets, sources[source]!));
        return mysqlSession(conn, options.allowWrites === true);
      },
    };
  },
});
