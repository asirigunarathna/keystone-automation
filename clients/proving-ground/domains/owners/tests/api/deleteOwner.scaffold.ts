// Scaffold (not run): rename to deleteOwner.spec.ts and replace the assertion with a real business rule (TQA-001).
import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';

test(
  'deleteOwner <rule under test>',
  { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:deleteOwner'] },
  async ({ api }) => {
    const res = await ownersApi(api).deleteOwner('<id>');
    expect(res.status).toBe(200);
  },
);
