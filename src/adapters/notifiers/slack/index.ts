import { defineAdapter, FrameworkError } from '@core';
import { postJson, runMessage, shouldNotify } from '../message';

/** Posts the run outcome to a Slack incoming webhook (secret SLACK_WEBHOOK_URL). */
export const slackNotifier = defineAdapter({
  name: 'slack',
  kind: 'notifier',
  version: '1.0.0',
  status: 'experimental',
  description: 'Run outcome to Slack via an incoming webhook; failures only by default.',
  create: ({ options, secrets }) => ({
    async notify(summary, run) {
      if (!shouldNotify(summary, options)) return;
      const url = await secrets.get(String(options.webhookSecret ?? 'SLACK_WEBHOOK_URL'));
      if (!url) throw new FrameworkError('Slack webhook secret is not set', 'NOTIFIER_NO_WEBHOOK');
      const m = runMessage(summary, run);
      const lines = [
        `*${m.title}*`,
        m.counts,
        ...m.failures.map((f) => `• ${f}`),
        ...(m.more ? [`…and ${m.more} more`] : []),
      ];
      if (m.url) lines.push(`<${m.url}|Open the run>`);
      await postJson(url, { text: lines.join('\n') });
    },
  }),
});
