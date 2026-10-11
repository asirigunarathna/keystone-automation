import { expect, test } from '@playwright/test';
import type { AdapterContext, DataSourceProvider } from '../../src/core';
import { mongodb, mysql, postgres } from '../../src/adapters';
import { mongoSession } from '../../src/adapters/data-sources/mongodb';
import { mysqlSession } from '../../src/adapters/data-sources/mysql';
import { postgresSession } from '../../src/adapters/data-sources/postgres';
import { guardStatement } from '../../src/adapters/data-sources/shared';
import { dbOpener } from '../../src/modules/data';

/** Database checks (#118): read-only by default, parameters bound, sessions per source. */
function fakePg() {
  const sent: [string, unknown[] | undefined][] = [];
  const client = {
    connect: async () => undefined,
    query: async (text: string, params?: unknown[]) => {
      sent.push([text, params]);
      return { rows: [{ id: 7, status: 'PAID' }] };
    },
    end: async () => {
      sent.push(['END', undefined]);
    },
  };
  return { client, sent };
}

test('a PostgreSQL session is read-only at the database and binds parameters', async () => {
  const { client, sent } = fakePg();
  const session = await postgresSession(client, false);
  expect(await session.query!('SELECT status FROM orders WHERE id = $1', [7])).toEqual([
    { id: 7, status: 'PAID' },
  ]);
  await session.close();
  expect(sent).toEqual([
    ['SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY', undefined],
    ['SELECT status FROM orders WHERE id = $1', [7]],
    ['END', undefined],
  ]);
});

test('writes and stacked statements are refused unless the client allows writes', async () => {
  const { client } = fakePg();
  const session = await postgresSession(client, false);
  for (const sql of [
    'DELETE FROM orders',
    'UPDATE orders SET status = 1',
    'SELECT 1; DROP TABLE orders',
    'insert into x values (1)',
  ])
    await expect(session.query!(sql)).rejects.toMatchObject({ code: 'DATA_WRITE_REFUSED' });
  expect(() => guardStatement('postgres', 'WITH t AS (SELECT 1) SELECT * FROM t;', false)).not.toThrow();
  const writable = await postgresSession(fakePg().client, true);
  await expect(writable.query!('DELETE FROM orders WHERE id = $1', [7])).resolves.toBeDefined();
});

test('a MySQL or MariaDB session is read-only and returns rows', async () => {
  const sent: string[] = [];
  const conn = {
    query: async (sql: string) => {
      sent.push(sql);
      return [[{ id: 1 }], []] as [unknown, unknown];
    },
    end: async () => undefined,
  };
  const session = await mysqlSession(conn, false);
  expect(await session.query!('SELECT id FROM users WHERE email = ?', ['qa@example.test'])).toEqual([
    { id: 1 },
  ]);
  expect(sent).toEqual(['SET SESSION TRANSACTION READ ONLY', 'SELECT id FROM users WHERE email = ?']);
});

test('a MongoDB or FerretDB session only finds, bounded', async () => {
  const calls: unknown[] = [];
  const db = {
    collection: (name: string) => ({
      find: (filter: Record<string, unknown>) => ({
        limit: (n: number) => ({
          toArray: async () => {
            calls.push([name, filter, n]);
            return [{ _id: 'a' }];
          },
        }),
      }),
    }),
  };
  const session = mongoSession(db, async () => undefined);
  expect(await session.find!('orders', { status: 'PAID' })).toEqual([{ _id: 'a' }]);
  await session.find!('orders', {}, { limit: 5 });
  expect(calls).toEqual([
    ['orders', { status: 'PAID' }, 100],
    ['orders', {}, 5],
  ]);
  expect(session.query).toBeUndefined();
});

test('adapters need named sources, and a missing driver says what to install', async () => {
  for (const a of [postgres, mysql, mongodb])
    expect(() => a.create({ options: {} } as unknown as AdapterContext)).toThrow(
      expect.objectContaining({ code: 'DATA_INVALID_OPTIONS' }),
    );
  const provider = mongodb.create({
    options: { sources: { orders: 'ORDERS_DB_URL' } },
    secrets: { get: () => 'mongodb://localhost/x' },
  } as unknown as AdapterContext) as DataSourceProvider;
  expect(provider.sources).toEqual(['orders']);
  // The Keystone repository does not install client drivers, so this proves the hint.
  await expect(provider.open('orders')).rejects.toMatchObject({
    code: 'DATA_DRIVER_MISSING',
    message: expect.stringContaining('npm install --save-dev mongodb'),
  });
});

test('db opens each source once per test, closes them all, and names unknown sources', async () => {
  const opened: string[] = [];
  const closed: string[] = [];
  const port: DataSourceProvider = {
    sources: ['orders', 'billing'],
    open: async (s) => {
      opened.push(s);
      return { query: async () => [], close: async () => void closed.push(s) };
    },
  };
  const { open, closeAll } = dbOpener([{ name: 'postgres', port }]);
  await open('orders');
  await open('orders');
  await open('billing');
  await expect(open('ledger')).rejects.toMatchObject({
    code: 'DATA_UNKNOWN_SOURCE',
    message: expect.stringContaining('orders, billing'),
  });
  await closeAll();
  expect(opened).toEqual(['orders', 'billing']);
  expect(closed).toEqual(['orders', 'billing']);
});
