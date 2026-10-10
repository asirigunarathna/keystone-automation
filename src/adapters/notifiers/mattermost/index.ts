import { defineAdapter, FrameworkError } from '@core';
import { postJson, runMessage, shouldNotify } from '../message';

/**
 * Mattermost (open source, self-hosted chat) through an incoming webhook, secret
 * MATTERMOST_WEBHOOK_URL. Rocket.Chat accepts the same payload on its incoming webhooks.
 */
export const mattermostNotifier = defineAdapter({
  name: 'mattermost',
  kind: 'notifier',
  version: '1.0.0',
  status: 'experimental',
  description:
    'Run outcome to Mattermost (open source) or Rocket.Chat via an incoming webhook; failures only by default.',
  create: ({ options, secrets }) => ({
    async notify(summary, run) {
      if (!shouldNotify(summary, options)) return;
      const url = await secrets.get(String(options.webhookSecret ?? 'MATTERMOST_WEBHOOK_URL'));
      if (!url) throw new FrameworkError('Mattermost webhook secret is not set', 'NOTIFIER_NO_WEBHOOK');
      const m = runMessage(summary, run);
      const lines = [
        `#### ${m.title}`,
        m.counts,
        ...m.failures.map((f) => `- ${f}`),
        ...(m.more ? [`…and ${m.more} more`] : []),
        ...(m.url ? [`[Open the run](${m.url})`] : []),
      ];
      await postJson(url, { username: String(options.username ?? 'Keystone'), text: lines.join('\n') });
    },
  }),
});
