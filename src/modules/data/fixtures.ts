import { test as base } from '@playwright/test';
import {
  FrameworkError,
  loadConfig,
  resolveAdapters,
  resolveSecrets,
  useModule,
  type DataSession,
  type DataSourceProvider,
} from '@core';
import { dataModule } from './module';

export interface Cleanup {
  /** Registers an undo step; steps run after the test in reverse order, pass or fail. */
  add(label: string, undo: () => Promise<unknown>): void;
}

/** Opens a configured data source by name, e.g. db('orders'); sessions close after the test. */
export type Db = (source: string) => Promise<DataSession>;

export interface DataFixtures {
  cleanup: Cleanup;
  /**
   * What the system stored, checked at the source (#118): `(await db('orders')).query(…)`. Sources
   * come from data-source adapters in client config; sessions are read-only unless allowed.
   */
  db: Db;
}

/** The db fixture's opener over the enabled data-source providers; exported for tests. */
export function dbOpener(providers: readonly { name: string; port: DataSourceProvider }[]) {
  const sessions = new Map<string, Promise<DataSession>>();
  const open: Db = (source) => {
    const provider = providers.find((p) => p.port.sources.includes(source));
    if (!provider) {
      const known = providers.flatMap((p) => p.port.sources);
      return Promise.reject(
        new FrameworkError(
          `No data source "${source}" (known: ${known.join(', ') || 'none — enable a data-source adapter'})`,
          'DATA_UNKNOWN_SOURCE',
        ),
      );
    }
    if (!sessions.has(source)) sessions.set(source, provider.port.open(source));
    return sessions.get(source)!;
  };
  const closeAll = async () => {
    for (const s of sessions.values()) await (await s.catch(() => undefined))?.close().catch(() => undefined);
  };
  return { open, closeAll };
}

export const test = base.extend<DataFixtures>({
  db: async ({}, use) => {
    const config = loadConfig();
    useModule(dataModule.name, config);
    const { open, closeAll } = dbOpener(resolveAdapters('data-source', config, resolveSecrets(config)));
    await use(open);
    await closeAll();
  },
  cleanup: async ({}, use, testInfo) => {
    useModule(dataModule.name, loadConfig());
    const steps: { label: string; undo: () => Promise<unknown> }[] = [];
    await use({ add: (label, undo) => void steps.push({ label, undo }) });
    for (const { label, undo } of steps.reverse()) {
      try {
        await undo();
      } catch (error) {
        // Leaked data is reported, never hidden, and never masks the test's own result.
        testInfo.annotations.push({
          type: 'amber',
          description: `cleanup failed (${label}): ${String((error as Error).message ?? error).split('\n')[0]}`,
        });
      }
    }
  },
});
