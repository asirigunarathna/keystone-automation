import { defineAdapter, FrameworkError } from '@core';
import { runMessage, shouldNotify } from '../message';

/**
 * ntfy (open source push notifications, self-hosted or ntfy.sh): phone and desktop alerts with no
 * account. Options: server (https://ntfy.sh by default). Secrets NTFY_TOPIC (on a public server
 * the topic name is the password: make it long and random) and optional NTFY_TOKEN.
 */
export const ntfyNotifier = defineAdapter({
  name: 'ntfy',
  kind: 'notifier',
  version: '1.0.0',
  status: 'experimental',
  description: 'Run outcome as a push notification through ntfy (open source); failures only by default.',
  create: ({ options, secrets }) => ({
    async notify(summary, run) {
      if (!shouldNotify(summary, options)) return;
      const topic = await secrets.get(String(options.topicSecret ?? 'NTFY_TOPIC'));
      if (!topic) throw new FrameworkError('ntfy topic secret is not set', 'NOTIFIER_NO_WEBHOOK');
      const token = await secrets.get('NTFY_TOKEN');
      const server = String(options.server ?? 'https://ntfy.sh').replace(/\/$/, '');
      const m = runMessage(summary, run);
      const failed = summary.status !== 'passed';
      const res = await fetch(`${server}/${encodeURIComponent(topic)}`, {
        method: 'POST',
        headers: {
          Title: m.title,
          Priority: failed ? 'high' : 'default',
          Tags: failed ? 'x' : 'white_check_mark',
          ...(m.url ? { Click: m.url } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: [m.counts, ...m.failures.map((f) => `• ${f}`), ...(m.more ? [`…and ${m.more} more`] : [])].join(
          '\n',
        ),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`ntfy answered ${res.status}`);
    },
  }),
});
