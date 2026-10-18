/**
 * A client's approved stories (#670): recorded beside its profile (deliveries/<client>/stories.json),
 * installed with every release as requirements/stories.json and seeded into the tracker its local
 * systems run, in the shape the requirement ledger reads (scripts/lib/requirement-verdicts.mjs):
 * a "Requirement: <id>" line, then "- AC-<n>: <criterion>" lines.
 */
import { z } from 'zod';

const id = z.string().regex(/^[A-Z][A-Z0-9]*(-[A-Z0-9]+)+$/, 'requirement id like DEMO-CHK-1');

export const storiesSchema = z.strictObject({
  /** Who approved them and when; Inception output is a proposal until the client approves it. */
  status: z.string().min(3),
  stories: z
    .array(
      z.strictObject({
        id,
        domain: z.string().regex(/^[a-z][a-z0-9-]*$/),
        title: z.string().min(3),
        criteria: z.array(z.string().min(10)).min(1),
      }),
    )
    .min(1),
});

/** Validates the stories against the profile: unique ids, known domains. */
export function checkStories(stories, profile) {
  const parsed = storiesSchema.parse(stories);
  const seen = new Set();
  for (const s of parsed.stories) {
    if (seen.has(s.id)) throw new Error(`Story id ${s.id} is used twice`);
    seen.add(s.id);
    if (!profile.domains.some((d) => d.name === s.domain))
      throw new Error(`Story ${s.id} names domain ${s.domain}, which the profile does not have`);
  }
  return parsed;
}

/** The tracker issue body the requirement ledger reads. */
export const storyBody = (s) =>
  [
    `Requirement: ${s.id}`,
    '',
    'Acceptance criteria:',
    ...s.criteria.map((c, i) => `- AC-${i + 1}: ${c}`),
  ].join('\n');
