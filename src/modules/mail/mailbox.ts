import { test as base, type TestInfo } from '@playwright/test';
import { FrameworkError, loadConfig, useAdapter, useModule, type MailMessage, type Mailbox } from '@core';
import { z } from 'zod';
import { mailModule } from './module';

/**
 * Email and one-time codes (#260): each test gets its own address, so parallel tests never read
 * each other's mail; it waits for the message the system sends and reads the code or link from it.
 */
export const mailOptionsSchema = z.object({
  enabled: z.boolean().optional(),
  version: z.string().optional(),
  /** Mailbox adapter enabled in client config: mailpit (local) or mailosaur (cloud). */
  adapter: z.string().default('mailpit'),
  /** Local part before the per-test tag, e.g. qa → qa+checkout-3f2a@example.test. */
  prefix: z
    .string()
    .regex(/^[a-z0-9._-]+$/i)
    .default('keystone'),
  timeoutMs: z.number().int().positive().default(30_000),
  pollMs: z.number().int().positive().default(1_000),
});

export interface WaitFor {
  /** Matches the subject: a substring or a pattern. */
  subject?: string | RegExp;
  timeoutMs?: number;
}

export interface MailboxFixture {
  /** This test's address (unique per test and retry); pass `tag` for several addresses in one test. */
  address(tag?: string): string;
  /** The newest message to `to` since the test started that matches, or a timeout error. */
  waitFor(to: string, match?: WaitFor): Promise<MailMessage>;
}

/** The first one-time code in a message: 4–8 digits by default. */
export function codeFrom(message: Pick<MailMessage, 'text' | 'subject'>, pattern = /\b(\d{4,8})\b/): string {
  const m = `${message.subject}\n${message.text}`.match(pattern);
  if (!m) throw new FrameworkError(`No code matching ${pattern} in "${message.subject}"`, 'MAIL_NO_CODE');
  return m[1] ?? m[0];
}

/** Links in a message (HTML hrefs first, then plain-text URLs), optionally those containing `contains`. */
export function linksFrom(message: Pick<MailMessage, 'text' | 'html'>, contains?: string): string[] {
  const hrefs = [...(message.html ?? '').matchAll(/href="([^"]+)"/gi)].map((m) =>
    m[1]!.replace(/&amp;/g, '&'),
  );
  // A sentence's closing punctuation is not part of the link.
  const plain = (message.text.match(/https?:\/\/[^\s<>"')]{1,2048}/g) ?? []).map((l) =>
    l.replace(/[.,;:!?]{1,8}$/, ''),
  );
  return [...new Set([...hrefs, ...plain])].filter((l) => !contains || l.includes(contains));
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);

/** This process's run token: the same address is never reused by a later run (DAT-002, #47). */
const RUN = `${Date.now().toString(36)}${process.env.TEST_WORKER_INDEX ?? ''}`;

/**
 * A short tag unique per run, test and attempt: systems that refuse a known address (registration)
 * accept every run, and retries never read an earlier attempt's mail.
 */
export const testTag = (info: Pick<TestInfo, 'testId' | 'retry' | 'title'>, run = RUN) =>
  `${slug(info.title)}-${info.testId.slice(0, 6)}-${run}${info.retry ? `-r${info.retry}` : ''}`;

export async function mailboxFor(
  mailbox: Mailbox,
  info: Pick<TestInfo, 'testId' | 'retry' | 'title'>,
  options: z.output<typeof mailOptionsSchema>,
  startedAt = new Date(),
): Promise<MailboxFixture> {
  const own = (tag?: string) =>
    `${options.prefix}+${testTag(info)}${tag ? `-${slug(tag)}` : ''}@${mailbox.domain}`.toLowerCase();
  return {
    address: own,
    async waitFor(to, { subject, timeoutMs = options.timeoutMs } = {}) {
      const matches = (m: MailMessage) =>
        !subject || (typeof subject === 'string' ? m.subject.includes(subject) : subject.test(m.subject));
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        const found = (await mailbox.messages({ to, since: startedAt })).filter(matches);
        if (found.length) return found.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0]!;
        if (Date.now() >= deadline)
          throw new FrameworkError(
            `No email to ${to}${subject ? ` with subject ${subject}` : ''} within ${timeoutMs} ms`,
            'MAIL_TIMEOUT',
          );
        await new Promise((r) => setTimeout(r, options.pollMs));
      }
    },
  };
}

export interface MailFixtures {
  mailbox: MailboxFixture;
}

export const test = base.extend<MailFixtures>({
  mailbox: async ({}, use, info) => {
    const config = loadConfig();
    useModule(mailModule.name, config);
    const options = mailOptionsSchema.parse(config.modules[mailModule.name] ?? {});
    const port = useAdapter('mailbox', options.adapter, config);
    const fixture = await mailboxFor(port, info, options);
    const used = new Set<string>();
    await use({
      address: (tag) => {
        const a = fixture.address(tag);
        used.add(a);
        return a;
      },
      waitFor: fixture.waitFor,
    });
    // Tests create their own data and clean it up (DAT-002): this test's mail goes with it.
    for (const a of used) await port.clear(a).catch(() => undefined);
  },
});
