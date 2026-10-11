/**
 * CI storage cleanup (#262): removes GitHub Actions artifacts and caches past their useful life,
 * so storage never grows silently. Complements retention-days on uploads and local image pruning.
 *
 *   npx keystone cleanup --repo <owner/name> [--artifact-days 14] [--cache-days 7] [--keep <cache key prefix>] [--dry-run]
 *
 * Token: GITHUB_TOKEN (the workflow's own token with actions: write). Artifacts older than
 * --artifact-days and caches not used for --cache-days are deleted; caches whose key starts with
 * a --keep prefix (e.g. keystone-history-) are kept, since they carry run history between runs.
 * Prints what it removed and the storage freed; --dry-run only prints.
 */
import { pathToFileURL } from 'node:url';

const DAY = 86_400_000;

/** Every page of a GitHub list endpoint ({ total_count, <key>: [...] }), 100 per page. */
async function list(api, token, route, key) {
  const items = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${api}${route}${route.includes('?') ? '&' : '?'}per_page=100&page=${page}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`GET ${route} answered ${res.status}`);
    const batch = (await res.json())[key] ?? [];
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

/** Artifacts and caches to delete, oldest first; pure, so the selection is tested without GitHub. */
export function selectForCleanup({ artifacts, caches }, { now, artifactDays, cacheDays, keep = [] }) {
  const old = (iso, days) => now - Date.parse(iso) > days * DAY;
  return {
    artifacts: artifacts
      .filter((a) => !a.expired && old(a.created_at, artifactDays))
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    caches: caches
      .filter((c) => !keep.some((k) => c.key.startsWith(k)) && old(c.last_accessed_at, cacheDays))
      .sort((a, b) => a.last_accessed_at.localeCompare(b.last_accessed_at)),
  };
}

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export async function cleanup({
  api = 'https://api.github.com',
  repo,
  token,
  artifactDays,
  cacheDays,
  keep,
  dryRun,
  now = Date.now(),
  log = console.log,
}) {
  const base = `/repos/${repo}/actions`;
  const found = {
    artifacts: await list(api, token, `${base}/artifacts`, 'artifacts'),
    caches: await list(api, token, `${base}/caches`, 'actions_caches'),
  };
  const { artifacts, caches } = selectForCleanup(found, { now, artifactDays, cacheDays, keep });
  const remove = async (route) => {
    if (dryRun) return;
    const res = await fetch(`${api}${route}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(30_000),
    });
    // 404: already gone (expired or removed by a parallel run) is fine.
    if (!res.ok && res.status !== 404) throw new Error(`DELETE ${route} answered ${res.status}`);
  };
  for (const a of artifacts) await remove(`${base}/artifacts/${a.id}`);
  for (const c of caches) await remove(`${base}/caches/${c.id}`);
  const freed =
    artifacts.reduce((n, a) => n + a.size_in_bytes, 0) + caches.reduce((n, c) => n + c.size_in_bytes, 0);
  log(
    `${dryRun ? 'would remove' : 'removed'} ${artifacts.length} of ${found.artifacts.length} artifact(s) and ${caches.length} of ${found.caches.length} cache(s), ${mb(freed)}`,
  );
  return { artifacts: artifacts.length, caches: caches.length, freed };
}

async function main() {
  const argv = process.argv.slice(2);
  const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);
  const repo = opt('repo', process.env.GITHUB_REPOSITORY);
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) {
    console.error(
      'Usage: GITHUB_TOKEN=… npx keystone cleanup --repo <owner/name> [--artifact-days 14] [--cache-days 7] [--keep <prefix>] [--dry-run]',
    );
    process.exit(1);
  }
  const keep = argv.flatMap((a, i) => (a === '--keep' ? [argv[i + 1]] : [])).filter(Boolean);
  await cleanup({
    api: opt('api', process.env.GITHUB_API_URL ?? 'https://api.github.com'),
    repo,
    token,
    artifactDays: Number(opt('artifact-days', 14)),
    cacheDays: Number(opt('cache-days', 7)),
    keep,
    dryRun: argv.includes('--dry-run'),
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
