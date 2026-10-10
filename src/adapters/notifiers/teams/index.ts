import { defineAdapter, FrameworkError } from '@core';
import { postJson, runMessage, shouldNotify } from '../message';

/** Posts the run outcome to Microsoft Teams through a Workflows webhook as an Adaptive Card (secret TEAMS_WEBHOOK_URL). */
export const teamsNotifier = defineAdapter({
  name: 'teams',
  kind: 'notifier',
  version: '1.0.0',
  status: 'experimental',
  description: 'Run outcome to Teams as an Adaptive Card; failures only by default.',
  create: ({ options, secrets }) => ({
    async notify(summary, run) {
      if (!shouldNotify(summary, options)) return;
      const url = await secrets.get(String(options.webhookSecret ?? 'TEAMS_WEBHOOK_URL'));
      if (!url) throw new FrameworkError('Teams webhook secret is not set', 'NOTIFIER_NO_WEBHOOK');
      const m = runMessage(summary, run);
      const body = [
        { type: 'TextBlock', text: m.title, weight: 'Bolder', size: 'Medium', wrap: true },
        { type: 'TextBlock', text: m.counts, wrap: true },
        ...m.failures.map((f) => ({ type: 'TextBlock', text: `• ${f}`, wrap: true, spacing: 'None' })),
        ...(m.more ? [{ type: 'TextBlock', text: `…and ${m.more} more`, isSubtle: true }] : []),
      ];
      await postJson(url, {
        type: 'message',
        attachments: [
          {
            contentType: 'application/vnd.microsoft.card.adaptive',
            content: {
              type: 'AdaptiveCard',
              version: '1.4',
              body,
              actions: m.url ? [{ type: 'Action.OpenUrl', title: 'Open the run', url: m.url }] : [],
            },
          },
        ],
      });
    },
  }),
});
