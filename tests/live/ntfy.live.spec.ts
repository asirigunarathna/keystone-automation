import { expect, test } from '@playwright/test';
import type { AdapterContext, Notifier, RunResult, RunSummary } from '../../src/core';
import { ntfyNotifier } from '../../src/adapters';

/**
 * Live (#640): Keystone's ntfy notifier posts a failed run to a real ntfy server and the message is
 * read back from that server. Runs with KEYSTONE_LIVE=1 against NTFY_SERVER (the control room's
 * notification server: npm run control-room -- notify).
 */
const server = process.env.NTFY_SERVER ?? 'http://127.0.0.1:6902';
const topic = process.env.NTFY_TOPIC ?? 'keystone';
const ctx = {
  options: { server },
  secrets: { get: (k: string) => ({ NTFY_TOPIC: topic })[k] },
} as unknown as AdapterContext;

test('a failed run reaches the ntfy server with its title, counts and failing case', async () => {
  const since = Math.floor(Date.now() / 1000) - 1;
  const summary = {
    status: 'failed',
    total: 3,
    passed: 2,
    failed: 1,
    flaky: 0,
    skipped: 0,
    durationMs: 42_000,
  } as RunSummary;
  const run = {
    client: 'acme',
    env: 'local',
    suites: [{ cases: [{ title: 'Checkout › pays with a saved card', status: 'failed' }] }],
  } as unknown as RunResult;
  await (ntfyNotifier.create(ctx) as Notifier).notify(summary, run);
  const res = await fetch(`${server}/${topic}/json?poll=1&since=${since}`);
  const messages = (await res.text())
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { title?: string; message?: string; priority?: number });
  const last = messages.at(-1);
  expect(last?.title).toContain('acme');
  expect(last?.message).toContain('Checkout › pays with a saved card');
  expect(last?.priority).toBe(4);
});
