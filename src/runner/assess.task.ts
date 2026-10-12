import fs from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import { loadConfig, PROJECT_ROOT, resolveAdapters, resolveSecrets } from '../core';
import '../adapters';

/**
 * The tracker half of the assessment (ADR 0018, #489), run by `npx keystone assess`: reads the
 * client's tickets through the tracker adapter they enabled (read-only) and records counts by type
 * and state. Without a tracker adapter it records that, so the report lists the gap.
 */
test('the client tracker is read for the assessment', async () => {
  const config = loadConfig();
  const trackers = resolveAdapters('tracker', config, resolveSecrets(config));
  const out = path.join(PROJECT_ROOT, 'reports/assessment-tickets.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (!trackers.length) {
    fs.writeFileSync(out, `${JSON.stringify({ tracker: null }, null, 2)}\n`);
    return;
  }
  const { name, port } = trackers[0]!;
  const tickets = await port.tickets({ limit: 500 });
  const count = (key: (t: (typeof tickets)[number]) => string) =>
    tickets.reduce<Record<string, number>>((m, t) => ({ ...m, [key(t)]: (m[key(t)] ?? 0) + 1 }), {});
  fs.writeFileSync(
    out,
    `${JSON.stringify(
      {
        tracker: name,
        total: tickets.length,
        byType: count((t) => t.type),
        byState: count((t) => (t.open ? 'open' : 'closed')),
        openBugs: tickets.filter((t) => t.type === 'bug' && t.open).length,
        withParent: tickets.filter((t) => t.parent).length,
      },
      null,
      2,
    )}\n`,
  );
});
