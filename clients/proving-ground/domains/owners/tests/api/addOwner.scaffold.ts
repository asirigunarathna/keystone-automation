// Scaffold (not run): rename to addOwner.spec.ts and replace the assertion with a real business rule (TQA-001).
import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';

test(
  'addOwner <rule under test>',
  { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:addOwner'] },
  async ({ api }) => {
    const res = await ownersApi(api).addOwner();
    expect(res.status).toBe(201);
  },
);
