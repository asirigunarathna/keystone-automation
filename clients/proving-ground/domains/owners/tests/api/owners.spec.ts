import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';
import { newOwner } from '../../data/owner.factory';

// Calls and schemas come from the generated client (npm run api:client), so the spec is the single
// source of truth for contracts; these tests carry only business rules.
test.describe('Owners API', () => {
  test(
    'lists owners that honour the contract',
    { tag: ['@smoke', '@domain:owners', '@layer:L3', '@op:listOwners'] },
    async ({ api }) => {
      const res = await ownersApi(api).listOwners();
      expect(res.body.length).toBeGreaterThan(0);
    },
  );

  test(
    'registers an owner, reads it back and removes it',
    {
      tag: [
        '@regression',
        '@e2e',
        '@domain:owners',
        '@layer:L4',
        '@op:addOwner',
        '@op:getOwner',
        '@op:deleteOwner',
      ],
    },
    async ({ api }) => {
      const owners = ownersApi(api);
      const draft = newOwner();
      const created = await owners.addOwner({ body: draft });
      const id = created.body.id!;
      try {
        const read = await owners.getOwner(id);
        expect(read.body).toMatchObject(draft);
      } finally {
        // The spec documents 200 for delete; the server answers 204 (upstream spec defect).
        await owners.deleteOwner(id, { expectStatus: 204, schema: undefined });
      }
      await owners.getOwner(id, { expectStatus: 404, schema: undefined });
    },
  );

  test(
    'rejects an owner without required fields',
    { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:addOwner'] },
    async ({ api }) => {
      const res = await ownersApi(api).addOwner({
        body: { firstName: '', lastName: 'X' },
        expectStatus: 400,
        schema: undefined,
      });
      expect(JSON.stringify(res.body)).toContain('telephone');
    },
  );
});
