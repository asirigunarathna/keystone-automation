// Scaffold (not run): rename to addPetToOwner.spec.ts and replace the assertion with a real business rule (TQA-001).
import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';

test(
  'addPetToOwner <rule under test>',
  { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:addPetToOwner'] },
  async ({ api }) => {
    const res = await ownersApi(api).addPetToOwner('<id>');
    expect(res.status).toBe(201);
  },
);
