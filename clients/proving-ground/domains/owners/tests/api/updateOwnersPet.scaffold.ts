// Scaffold (not run): rename to updateOwnersPet.spec.ts and replace the assertion with a real business rule (TQA-001).
import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';

test(
  'updateOwnersPet <rule under test>',
  { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:updateOwnersPet'] },
  async ({ api }) => {
    const res = await ownersApi(api).updateOwnersPet('<id>', '<id>');
    expect(res.status).toBe(204);
  },
);
