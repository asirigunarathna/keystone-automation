// Scaffold (not run): rename to listOwners.spec.ts and replace the assertion with a real business rule (TQA-001).
import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';

test(
  'listOwners <rule under test>',
  { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:listOwners'] },
  async ({ api }) => {
    const res = await ownersApi(api).listOwners();
    expect(res.status).toBe(200);
  },
);
