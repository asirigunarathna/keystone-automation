import { defineAdapter, FrameworkError } from '@core';

interface Summary {
  ID: string;
  From?: { Address: string };
  To?: { Address: string }[];
  Subject: string;
  Created: string;
}

/**
 * Mailpit, the local email catcher (SMTP on 1025, API on 8025): systems under test send to it as
 * their SMTP server and nothing leaves the machine. Options: url (http://localhost:8025),
 * domain (the address domain tests use, default example.test).
 */
export const mailpit = defineAdapter({
  name: 'mailpit',
  kind: 'mailbox',
  version: '1.0.0',
  status: 'experimental',
  description: 'Mailpit local email catcher (HTTP API); for systems under test sending to its SMTP port.',
  create: ({ options }) => {
    const base = String(options.url ?? 'http://localhost:8025').replace(/\/$/, '');
    const call = async <T>(method: 'GET' | 'DELETE', route: string): Promise<T> => {
      const res = await fetch(`${base}${route}`, { method, signal: AbortSignal.timeout(10_000) }).catch(
        (e: Error) => {
          throw new FrameworkError(
            `Mailpit at ${base} is not reachable: ${e.message}`,
            'MAILBOX_UNREACHABLE',
          );
        },
      );
      if (!res.ok)
        throw new FrameworkError(
          `Mailpit ${method} ${route.split('?')[0]} answered ${res.status}`,
          'MAILBOX_FAILED',
        );
      return (method === 'GET' ? res.json() : undefined) as Promise<T>;
    };
    const query = (to: string) => encodeURIComponent(`to:"${to}"`);
    return {
      domain: String(options.domain ?? 'example.test'),
      async messages({ to, since }) {
        const { messages = [] } = await call<{ messages?: Summary[] }>(
          'GET',
          `/api/v1/search?query=${query(to)}&limit=50`,
        );
        const recent = messages.filter((m) => Date.parse(m.Created) >= since.getTime());
        return Promise.all(
          recent.map(async (m) => {
            const full = await call<{ Text?: string; HTML?: string }>('GET', `/api/v1/message/${m.ID}`);
            return {
              id: m.ID,
              from: m.From?.Address ?? '',
              to: (m.To ?? []).map((t) => t.Address),
              subject: m.Subject,
              text: full.Text ?? '',
              ...(full.HTML ? { html: full.HTML } : {}),
              receivedAt: m.Created,
            };
          }),
        );
      },
      async clear(to) {
        await call('DELETE', `/api/v1/search?query=${query(to)}`);
      },
    };
  },
});
