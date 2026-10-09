// Scaffold (not run): rename to getOwner.spec.ts and replace the assertion with a real business rule (TQA-001).
import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';

test(
  'getOwner <rule under test>',
  { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:getOwner'] },
  async ({ api }) => {
    const res = await ownersApi(api).getOwner('<id>');
    expect(res.status).toBe(200);
  },
);
