import { defineAdapter, type DataSession } from '@core';
import { connectionUrl, driver, sourcesOf } from '../shared';

const NAME = 'mongodb';

interface MongoDb {
  collection(name: string): {
    find(filter: Record<string, unknown>): {
      limit(n: number): { toArray(): Promise<Record<string, unknown>[]> };
    };
  };
}

/** A read-only session over one database: find only, bounded. */
export function mongoSession(db: MongoDb, close: () => Promise<void>): DataSession {
  return {
    find: (collection, filter, { limit = 100 } = {}) =>
      db.collection(collection).find(filter).limit(limit).toArray(),
    close,
  };
}

/**
 * MongoDB and FerretDB (open source, Apache-2.0, MongoDB-compatible on PostgreSQL) through the
 * mongodb driver (Apache-2.0),
 * which the client installs. Options: sources (source name → secret holding a mongodb:// URL that
 * names the database). Sessions only read.
 */
export const mongodb = defineAdapter({
  name: NAME,
  kind: 'data-source',
  version: '1.0.0',
  status: 'experimental',
  description: 'MongoDB and FerretDB checks (mongodb driver): find only, bounded.',
  create: ({ options, secrets }) => {
    const sources = sourcesOf(NAME, options);
    return {
      sources: Object.keys(sources),
      async open(source) {
        const m = await driver<{
          MongoClient: new (
            url: string,
            o: object,
          ) => { connect(): Promise<{ db(): MongoDb; close(): Promise<void> }> };
        }>(NAME, 'mongodb');
        const client = await new m.MongoClient(await connectionUrl(NAME, secrets, sources[source]!), {
          serverSelectionTimeoutMS: 10_000,
          readPreference: 'secondaryPreferred',
        }).connect();
        return mongoSession(client.db(), () => client.close());
      },
    };
  },
});
