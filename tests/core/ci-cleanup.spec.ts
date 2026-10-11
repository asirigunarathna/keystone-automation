import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

type Item = Record<string, unknown> & { id: number };
interface Tool {
  selectForCleanup: (
    found: { artifacts: Item[]; caches: Item[] },
    o: { now: number; artifactDays: number; cacheDays: number; keep?: string[] },
  ) => { artifacts: Item[]; caches: Item[] };
  cleanup: (o: Record<string, unknown>) => Promise<{ artifacts: number; caches: number; freed: number }>;
}
const load = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/ci-cleanup.mjs')).href)) as Tool;

/** CI storage cleanup (#262): what is old, what is kept, and the calls made to GitHub. */
const now = Date.parse('2026-10-10T00:00:00Z');
const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

test('old artifacts and unused caches are selected; run history and expired artifacts are left', async () => {
  const { selectForCleanup } = await load();
  const selected = selectForCleanup(
    {
      artifacts: [
        { id: 1, created_at: daysAgo(20), expired: false, size_in_bytes: 10 },
        { id: 2, created_at: daysAgo(3), expired: false, size_in_bytes: 10 },
        { id: 3, created_at: daysAgo(30), expired: true, size_in_bytes: 10 },
        { id: 4, created_at: daysAgo(15), expired: false, size_in_bytes: 10 },
      ],
      caches: [
        { id: 7, key: 'pw-Linux-abc', last_accessed_at: daysAgo(9), size_in_bytes: 5 },
        { id: 8, key: 'keystone-history-dev-1', last_accessed_at: daysAgo(40), size_in_bytes: 5 },
        { id: 9, key: 'npm-Linux-xyz', last_accessed_at: daysAgo(2), size_in_bytes: 5 },
      ],
    },
    { now, artifactDays: 14, cacheDays: 7, keep: ['keystone-history-'] },
  );
  expect(selected.artifacts.map((a) => a.id)).toEqual([1, 4]);
  expect(selected.caches.map((c) => c.id)).toEqual([7]);
});

test('cleanup pages through GitHub, deletes the selection and reports the storage freed', async () => {
  const { cleanup } = await load();
  const seen: string[] = [];
  const server = http.createServer((req, res) => {
    seen.push(`${req.method} ${req.url} ${req.headers.authorization}`);
    const url = new URL(req.url!, 'http://x');
    const page = Number(url.searchParams.get('page'));
    res.writeHead(200, { 'content-type': 'application/json' });
    if (url.pathname.endsWith('/artifacts'))
      return res.end(
        JSON.stringify({
          artifacts:
            page === 1
              ? Array.from({ length: 100 }, (_, i) => ({
                  id: i + 1,
                  created_at: daysAgo(1),
                  expired: false,
                  size_in_bytes: 1,
                }))
              : [{ id: 500, created_at: daysAgo(30), expired: false, size_in_bytes: 2 * 1024 * 1024 }],
        }),
      );
    if (url.pathname.endsWith('/caches'))
      return res.end(
        JSON.stringify({
          actions_caches: [
            { id: 9, key: 'pw-old', last_accessed_at: daysAgo(10), size_in_bytes: 1024 * 1024 },
          ],
        }),
      );
    res.end('{}');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const logs: string[] = [];
  try {
    const dry = await cleanup({
      api,
      repo: 'acme/tests',
      token: 't0k',
      artifactDays: 14,
      cacheDays: 7,
      dryRun: true,
      now,
      log: (m: string) => logs.push(m),
    });
    expect(dry).toEqual({ artifacts: 1, caches: 1, freed: 3 * 1024 * 1024 });
    expect(seen.filter((s) => s.startsWith('DELETE'))).toEqual([]);
    await cleanup({
      api,
      repo: 'acme/tests',
      token: 't0k',
      artifactDays: 14,
      cacheDays: 7,
      now,
      log: (m: string) => logs.push(m),
    });
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
  expect(seen.filter((s) => s.startsWith('DELETE'))).toEqual([
    'DELETE /repos/acme/tests/actions/artifacts/500 Bearer t0k',
    'DELETE /repos/acme/tests/actions/caches/9 Bearer t0k',
  ]);
  expect(seen).toContain('GET /repos/acme/tests/actions/artifacts?per_page=100&page=2 Bearer t0k');
  expect(logs).toEqual([
    'would remove 1 of 101 artifact(s) and 1 of 1 cache(s), 3.0 MB',
    'removed 1 of 101 artifact(s) and 1 of 1 cache(s), 3.0 MB',
  ]);
});
