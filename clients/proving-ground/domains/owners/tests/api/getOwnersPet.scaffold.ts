// Scaffold (not run): rename to getOwnersPet.spec.ts and replace the assertion with a real business rule (TQA-001).
import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';

test(
  'getOwnersPet <rule under test>',
  { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:getOwnersPet'] },
  async ({ api }) => {
    const res = await ownersApi(api).getOwnersPet('<id>', '<id>');
    expect(res.status).toBe(200);
  },
);
