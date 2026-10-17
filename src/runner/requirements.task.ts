import fs from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import { loadConfig, PROJECT_ROOT, resolveAdapters, resolveSecrets } from '../core';
import '../adapters';

/**
 * The tracker half of the requirement ledger (#535), run by `npx keystone requirements`: reads the
 * client's stories, epics and bugs with their bodies (acceptance criteria) and when they last changed,
 * through the tracker adapter they enabled. Read-only.
 */
test('the client tracker stories are read for the requirement ledger', async () => {
  const config = loadConfig();
  const trackers = resolveAdapters('tracker', config, resolveSecrets(config));
  const out = path.join(PROJECT_ROOT, 'reports/requirement-tickets.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tickets = trackers.length
    ? await trackers[0]!.port.tickets({ types: ['story', 'epic', 'bug'], limit: 100 })
    : [];
  fs.writeFileSync(out, `${JSON.stringify({ tracker: trackers[0]?.name ?? null, tickets }, null, 2)}\n`);
});
