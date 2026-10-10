import { createHmac } from 'node:crypto';
import { defineAdapter, FrameworkError } from '@core';
import { runMessage, shouldNotify } from '../message';

/**
 * Any HTTP endpoint (n8n, Node-RED, an internal service, a chat bridge): POSTs the run outcome as
 * JSON to WEBHOOK_URL. With WEBHOOK_SECRET set, the body is signed with HMAC-SHA256 in
 * X-Keystone-Signature (sha256=<hex>), so the receiver can reject forged calls.
 */
export const webhookNotifier = defineAdapter({
  name: 'webhook',
  kind: 'notifier',
  version: '1.0.0',
  status: 'experimental',
  description: 'Run outcome as signed JSON to any HTTP endpoint (n8n, Node-RED, internal services).',
  create: ({ options, secrets }) => ({
    async notify(summary, run) {
      if (!shouldNotify(summary, options)) return;
      const url = await secrets.get(String(options.urlSecret ?? 'WEBHOOK_URL'));
      if (!url) throw new FrameworkError('Webhook URL secret is not set', 'NOTIFIER_NO_WEBHOOK');
      const signingKey = await secrets.get('WEBHOOK_SECRET');
      const body = JSON.stringify({
        event: 'keystone.run.finished',
        run: { id: run.id, client: run.client, env: run.env, status: run.status, ci: run.ci },
        summary,
        message: runMessage(summary, run),
      });
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(signingKey
            ? {
                'x-keystone-signature': `sha256=${createHmac('sha256', signingKey).update(body).digest('hex')}`,
              }
            : {}),
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`webhook answered ${res.status}`);
    },
  }),
});
