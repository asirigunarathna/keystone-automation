import { Buffer } from 'node:buffer';
import { defineAdapter, FrameworkError } from '@core';

interface Message {
  id: string;
  received: string;
  subject: string;
  from?: { email: string }[];
  to?: { email: string }[];
  text?: { body?: string };
  html?: { body?: string };
}

/**
 * Mailosaur cloud inboxes, for systems in shared environments that send real email: every address
 * at <server>.mailosaur.net lands in the server's inbox. Options: server (the server id).
 * Secret MAILOSAUR_API_KEY.
 */
export const mailosaur = defineAdapter({
  name: 'mailosaur',
  kind: 'mailbox',
  version: '1.0.0',
  status: 'experimental',
  description:
    'Mailosaur cloud inboxes (<server>.mailosaur.net) for shared environments that send real email.',
  create: ({ options, secrets }) => {
    const server = String(options.server ?? '');
    if (!/^[a-z0-9]+$/i.test(server))
      throw new FrameworkError('Mailosaur needs options.server (the server id)', 'MAILBOX_INVALID_OPTIONS');
    const api = String(options.url ?? 'https://mailosaur.com').replace(/\/$/, '');
    const call = async <T>(method: 'GET' | 'POST' | 'DELETE', route: string, body?: unknown): Promise<T> => {
      const key = await secrets.get('MAILOSAUR_API_KEY');
      if (!key)
        throw new FrameworkError('Mailosaur needs the secret MAILOSAUR_API_KEY', 'MAILBOX_AUTH_MISSING');
      const res = await fetch(`${api}${route}`, {
        method,
        headers: {
          authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok)
        throw new FrameworkError(
          `Mailosaur ${method} ${route.split('?')[0]} answered ${res.status}`,
          'MAILBOX_FAILED',
        );
      return (res.status === 204 ? undefined : res.json()) as Promise<T>;
    };
    return {
      domain: `${server}.mailosaur.net`,
      async messages({ to, since }) {
        const { items = [] } = await call<{ items?: { id: string }[] }>(
          'POST',
          `/api/messages/search?server=${server}&receivedAfter=${encodeURIComponent(since.toISOString())}`,
          { sentTo: to },
        );
        const full = await Promise.all(items.map((m) => call<Message>('GET', `/api/messages/${m.id}`)));
        return full.map((m) => ({
          id: m.id,
          from: m.from?.[0]?.email ?? '',
          to: (m.to ?? []).map((t) => t.email),
          subject: m.subject,
          text: m.text?.body ?? '',
          ...(m.html?.body ? { html: m.html.body } : {}),
          receivedAt: m.received,
        }));
      },
      async clear(to) {
        const { items = [] } = await call<{ items?: { id: string }[] }>(
          'POST',
          `/api/messages/search?server=${server}`,
          { sentTo: to },
        );
        await Promise.all(items.map((m) => call('DELETE', `/api/messages/${m.id}`)));
      },
    };
  },
});
