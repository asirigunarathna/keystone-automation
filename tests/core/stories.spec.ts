import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Delivery tooling is IP: present in the Keystone repo, absent in client exports.
const lib = path.join(PROJECT_ROOT, 'scripts/lib/stories.mjs');
test.skip(!fs.existsSync(lib), 'generator not shipped in client exports');
const load = async () => import(pathToFileURL(lib).href);
const profile = { domains: [{ name: 'checkout' }, { name: 'catalogue' }] };

test.describe('approved stories carried with the profile (#670)', () => {
  test('stories need unique ids, known domains and at least one criterion', async () => {
    const { checkStories } = await load();
    const story = {
      id: 'DEMO-CHK-1',
      domain: 'checkout',
      title: 'Pay',
      criteria: ['A paid order is confirmed with its id'],
    };
    expect(checkStories({ status: 'approved', stories: [story] }, profile).stories).toHaveLength(1);
    expect(() => checkStories({ status: 'approved', stories: [story, story] }, profile)).toThrow(
      /used twice/,
    );
    expect(() =>
      checkStories({ status: 'approved', stories: [{ ...story, domain: 'billing' }] }, profile),
    ).toThrow(/does not have/);
    expect(() =>
      checkStories({ status: 'approved', stories: [{ ...story, criteria: [] }] }, profile),
    ).toThrow();
    expect(() =>
      checkStories({ status: 'approved', stories: [{ ...story, id: 'chk1' }] }, profile),
    ).toThrow();
  });

  test('the issue body is what the requirement ledger reads', async () => {
    const { storyBody } = await load();
    const { parseStory } = await import(
      pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/requirement-verdicts.mjs')).href
    );
    const body = storyBody({
      id: 'DEMO-CAT-1',
      criteria: ['Search lists every match', 'An empty search says so'],
    });
    expect(body).toBe(
      'Requirement: DEMO-CAT-1\n\nAcceptance criteria:\n- AC-1: Search lists every match\n- AC-2: An empty search says so',
    );
    // Read back by the ledger's own parser: the requirement and every criterion.
    const parsed = parseStory({ key: '#7', title: 'Search', body });
    expect(parsed.requirement).toBe('DEMO-CAT-1');
    expect(parsed.criteria).toEqual([
      { id: 'AC-1', text: 'Search lists every match' },
      { id: 'AC-2', text: 'An empty search says so' },
    ]);
  });

  test("the demo's recorded stories are approved and match its profile", async () => {
    const { checkStories } = await load();
    const dir = path.join(PROJECT_ROOT, 'deliveries/ai-dlc-demo');
    test.skip(!fs.existsSync(path.join(dir, 'stories.json')), 'no demo delivery record');
    const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const s = checkStories(read('stories.json'), read('profile.json'));
    expect(s.status).toMatch(/^approved by the owner/);
    expect(s.stories.length).toBe(11);
    expect(s.stories.flatMap((x: { criteria: string[] }) => x.criteria).length).toBe(29);
  });
});
