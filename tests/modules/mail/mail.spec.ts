import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import type { AdapterContext, Mailbox } from '../../../src/core';
import { mailosaur, mailpit } from '../../../src/adapters';
import { codeFrom, linksFrom, mailboxFor, mailOptionsSchema, testTag } from '../../../src/modules/mail';

/** Email and one-time codes (#260): addresses, waiting, extraction, and the two mailbox APIs. */
const info = { testId: 'a1b2c3d4e5', retry: 0, title: 'Verifies a new account' };
const options = mailOptionsSchema.parse({ pollMs: 20, timeoutMs: 500 });

async function standIn(handler: (req: http.IncomingMessage, body: string) => [number, unknown]) {
  const seen: string[] = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      seen.push(`${req.method} ${req.url}${body ? ` ${body}` : ''}`);
      const [status, json] = handler(req, body);
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(json === undefined ? '' : JSON.stringify(json));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    seen,
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

test('each run, test and retry gets its own address on the mailbox domain', async () => {
  const box = { domain: 'example.test' } as Mailbox;
  const first = await mailboxFor(box, info, options);
  const retry = await mailboxFor(box, { ...info, retry: 1 }, options);
  const address = /^keystone\+verifies-a-new-account-a1b2c3-([a-z0-9]+)@example\.test$/;
  expect(first.address()).toMatch(address);
  expect(first.address('Second User')).toMatch(/-second-user@example\.test$/);
  expect(retry.address()).toMatch(/-r1@example\.test$/);
  // A later run never reuses an address a system may already have registered (#47).
  expect(testTag(info, 'run1')).not.toBe(testTag(info, 'run2'));
  expect(testTag(info, 'run1')).toBe('verifies-a-new-account-a1b2c3-run1');
  expect(testTag({ ...info, title: 'x'.repeat(80) }, 'r').length).toBeLessThanOrEqual(33);
});

test('codes and links are read from the message', () => {
  const message = {
    subject: 'Your code',
    text: 'Use 482913 to sign in. Or open https://shop.test/verify?t=abc&u=1. Order 12 ships soon.',
    html: '<a href="https://shop.test/verify?t=abc&amp;u=1">Verify</a> <a href="https://shop.test/help">Help</a>',
  };
  expect(codeFrom(message)).toBe('482913');
  expect(codeFrom({ subject: 'Code: AB12CD', text: '' }, /Code: ([A-Z0-9]{6})/)).toBe('AB12CD');
  expect(linksFrom(message)).toEqual(['https://shop.test/verify?t=abc&u=1', 'https://shop.test/help']);
  expect(linksFrom(message, '/verify')).toEqual(['https://shop.test/verify?t=abc&u=1']);
  expect(() => codeFrom({ subject: 'Hi', text: 'no digits' })).toThrow(
    expect.objectContaining({ code: 'MAIL_NO_CODE' }),
  );
});

/** A mailbox whose messages arrive on the third look. */
function arrivingMailbox() {
  const look = { calls: 0 };
  const arrived = [
    {
      id: '1',
      from: 'shop@x',
      to: ['a@example.test'],
      subject: 'Welcome',
      text: '',
      receivedAt: '2026-10-10T10:00:01Z',
    },
    {
      id: '2',
      from: 'shop@x',
      to: ['a@example.test'],
      subject: 'Your code',
      text: '111111',
      receivedAt: '2026-10-10T10:00:02Z',
    },
    {
      id: '3',
      from: 'shop@x',
      to: ['a@example.test'],
      subject: 'Your code',
      text: '222222',
      receivedAt: '2026-10-10T10:00:05Z',
    },
  ];
  const box: Mailbox = {
    domain: 'example.test',
    messages: async () => (++look.calls < 3 ? [] : arrived),
    clear: async () => undefined,
  };
  return { box, look };
}

test('waitFor polls until a matching message arrives, newest first, and times out clearly', async () => {
  const { box, look } = arrivingMailbox();
  const fixture = await mailboxFor(box, info, options);
  expect((await fixture.waitFor('a@example.test', { subject: /code/ })).id).toBe('3');
  expect(look.calls).toBe(3);
  const empty = await mailboxFor({ ...box, messages: async () => [] }, info, options);
  await expect(empty.waitFor('a@example.test', { subject: 'Reset', timeoutMs: 60 })).rejects.toMatchObject({
    code: 'MAIL_TIMEOUT',
  });
});

test('Mailpit searches by recipient, reads bodies, drops older mail and clears the inbox', async () => {
  const tool = await standIn((req) => {
    if (req.url?.startsWith('/api/v1/search') && req.method === 'GET')
      return [
        200,
        {
          messages: [
            {
              ID: 'new',
              From: { Address: 'shop@x' },
              To: [{ Address: 'a@example.test' }],
              Subject: 'Code',
              Created: '2026-10-10T10:00:05Z',
            },
            {
              ID: 'old',
              From: { Address: 'shop@x' },
              To: [{ Address: 'a@example.test' }],
              Subject: 'Code',
              Created: '2026-10-10T09:00:00Z',
            },
          ],
        },
      ];
    if (req.url === '/api/v1/message/new') return [200, { Text: 'Use 123456', HTML: '<b>Use 123456</b>' }];
    return [200, undefined];
  });
  try {
    const box = mailpit.create({ options: { url: tool.url } } as unknown as AdapterContext);
    const found = await box.messages({ to: 'a@example.test', since: new Date('2026-10-10T10:00:00Z') });
    expect(found).toEqual([
      {
        id: 'new',
        from: 'shop@x',
        to: ['a@example.test'],
        subject: 'Code',
        text: 'Use 123456',
        html: '<b>Use 123456</b>',
        receivedAt: '2026-10-10T10:00:05Z',
      },
    ]);
    await box.clear('a@example.test');
  } finally {
    await tool.close();
  }
  expect(tool.seen).toEqual([
    `GET /api/v1/search?query=${encodeURIComponent('to:"a@example.test"')}&limit=50`,
    'GET /api/v1/message/new',
    `DELETE /api/v1/search?query=${encodeURIComponent('to:"a@example.test"')}`,
  ]);
});

test('Mailosaur searches the server inbox with the API key and maps messages', async () => {
  const tool = await standIn((req) => {
    if (req.url?.startsWith('/api/messages/search')) return [200, { items: [{ id: 'm1' }] }];
    if (req.url === '/api/messages/m1' && req.method === 'GET')
      return [
        200,
        {
          id: 'm1',
          received: '2026-10-10T10:00:03Z',
          subject: 'Reset your password',
          from: [{ email: 'no-reply@shop.test' }],
          to: [{ email: 'a@abc123.mailosaur.net' }],
          text: { body: 'Reset: https://shop.test/reset?t=1' },
          html: { body: '<a href="https://shop.test/reset?t=1">Reset</a>' },
        },
      ];
    return [204, undefined];
  });
  try {
    const ctx = (secrets: Record<string, string>) =>
      ({
        options: { server: 'abc123', url: tool.url },
        secrets: { get: (k: string) => secrets[k] },
      }) as unknown as AdapterContext;
    const box = mailosaur.create(ctx({ MAILOSAUR_API_KEY: 'key' }));
    expect(box.domain).toBe('abc123.mailosaur.net');
    const [m] = await box.messages({ to: 'a@abc123.mailosaur.net', since: new Date('2026-10-10T10:00:00Z') });
    expect(m).toMatchObject({ id: 'm1', from: 'no-reply@shop.test', subject: 'Reset your password' });
    expect(linksFrom(m!)).toEqual(['https://shop.test/reset?t=1']);
    await box.clear('a@abc123.mailosaur.net');
    await expect(mailosaur.create(ctx({})).messages({ to: 'x', since: new Date() })).rejects.toMatchObject({
      code: 'MAILBOX_AUTH_MISSING',
    });
  } finally {
    await tool.close();
  }
  expect(tool.seen[0]).toBe(
    `POST /api/messages/search?server=abc123&receivedAfter=${encodeURIComponent('2026-10-10T10:00:00.000Z')} {"sentTo":"a@abc123.mailosaur.net"}`,
  );
  expect(tool.seen).toContain('DELETE /api/messages/m1');
  expect(() => mailosaur.create({ options: {} } as unknown as AdapterContext)).toThrow(
    expect.objectContaining({ code: 'MAILBOX_INVALID_OPTIONS' }),
  );
});
