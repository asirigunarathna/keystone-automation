import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Guided client setup (#487): answers in, a valid profile out, the same as hand-written ones.
type Profile = Record<string, unknown> & { facts: string[]; wants: string[]; systems: { name: string }[] };
type Question = { id: string; retry?: boolean; text: string };
const lib = async () => ({
  ...((await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/guided.mjs')).href)) as {
    guide: (ask: (q: Question) => Promise<string>, opts: object) => Promise<Profile>;
  }),
  ...((await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/profile.mjs')).href)) as {
    profileSchema: { parse: (p: unknown) => unknown };
  }),
});
const catalogue = JSON.parse(
  readFileSync(path.join(PROJECT_ROOT, 'catalogue/capabilities.json'), 'utf8'),
).capabilities;
const from = (answers: Record<string, string>) => async (q: Question) => {
  if (q.retry) throw new Error(q.text);
  return answers[q.id] ?? '';
};

test('re-running on an existing profile with every default reproduces it', async () => {
  const { guide, profileSchema } = await lib();
  const example = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'catalogue/profile.example.json'), 'utf8'));
  const again = await guide(from({}), { catalogue, from: example });
  expect(profileSchema.parse(again)).toEqual(profileSchema.parse(example));
});

test('a new client: facts guide the suggested capabilities, the profile is valid', async () => {
  const { guide, profileSchema } = await lib();
  const profile = await guide(
    from({
      client: 'globex',
      summary: 'Retail web shop and a payments API with personal data',
      systems: 'shop, payments-api',
      'systems.shop.kind': 'web',
      'systems.shop.urls.dev': 'https://dev.shop.globex.test/',
      'systems.payments-api.kind': 'api',
      'systems.payments-api.openapi': 'https://dev.api.globex.test/openapi.json',
      domains: 'checkout',
      'domains.checkout.risk': 'high',
      'domains.checkout.journeys': 'Pay by card; Refund an order',
      facts: 'personal-data, payments, performance-critical',
    }),
    { catalogue },
  );
  expect(() => profileSchema.parse(profile)).not.toThrow();
  expect(profile.facts).toEqual(['personal-data', 'payments', 'performance-critical']);
  expect(profile.wants).toEqual(
    expect.arrayContaining(['web-functional', 'api-functional', 'api-layers', 'performance', 'security']),
  );
  expect(profile.wants).not.toContain('mobile');
});

test('a wrong answer is refused with its reason', async () => {
  const { guide } = await lib();
  await expect(guide(from({ client: 'Globex Inc' }), { catalogue })).rejects.toThrow(/lower-case letters/);
  await expect(
    guide(
      from({
        client: 'globex',
        summary: 'A shop with a web front end',
        systems: 'shop',
        'systems.shop.kind': 'desktop',
      }),
      {
        catalogue,
      },
    ),
  ).rejects.toThrow(/one of: web, api, mobile, events/);
});
