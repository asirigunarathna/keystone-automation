import { expect, test } from '@framework';
import { ownersApi } from '../../api/owners.generated';
import { newOwner } from '../../data/owner.factory';

// Calls and schemas come from the generated client (npm run api:client), so the spec is the single
// source of truth for contracts; these tests carry only business rules.
test.describe('Owners API', () => {
  test(
    'lists owners that honour the contract',
    { tag: ['@smoke', '@domain:owners', '@layer:L3', '@op:listOwners', '@technique:contract'] },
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
        '@technique:state-transition',
        '@risk:owner-records',
      ],
    },
    async ({ api }) => {
      const owners = ownersApi(api);
      const draft = newOwner();
      const created = await owners.addOwner({ body: draft });
      const id = created.body.id!;
      const read = await owners.getOwner(id);
      expect(read.body).toMatchObject(draft);
      // The spec documents 200 for delete; the server answers 204 (upstream spec defect).
      await owners.deleteOwner(id, { expectStatus: 204, schema: undefined });
      await owners.getOwner(id, { expectStatus: 404, schema: undefined });
    },
  );

  test(
    'updates an owner’s telephone',
    {
      tag: [
        '@regression',
        '@domain:owners',
        '@layer:L3',
        '@op:addOwner',
        '@op:updateOwner',
        '@technique:equivalence-partitioning',
        '@risk:owner-records',
      ],
    },
    async ({ api, cleanup }) => {
      const owners = ownersApi(api);
      const draft = newOwner();
      const id = (await owners.addOwner({ body: draft })).body.id!;
      cleanup.add(`owner ${id}`, () => owners.deleteOwner(id, { expectStatus: 204, schema: undefined }));

      // Like delete, update answers 204 where the spec documents 200 (upstream spec defect).
      await owners.updateOwner(id, {
        body: { ...draft, telephone: '0987654321' },
        expectStatus: 204,
        schema: undefined,
      });
      expect((await owners.getOwner(id)).body.telephone).toBe('0987654321');
    },
  );

  test(
    'rejects an owner without required fields',
    {
      tag: [
        '@regression',
        '@domain:owners',
        '@layer:L3',
        '@op:addOwner',
        '@technique:equivalence-partitioning',
        '@risk:owner-records',
      ],
    },
    async ({ api }) => {
      const res = await ownersApi(api).addOwner({
        body: { firstName: '', lastName: 'X' },
        expectStatus: 400,
        schema: undefined,
      });
      expect(JSON.stringify(res.body)).toContain('telephone');
    },
  );

  // Error guessing (DES-009, DES-010): telephone numbers as people actually type them, which the
  // spec forbids (digits only). Fictional numbers (DAT-001).
  for (const telephone of ['+44 20 7946 0000', '020-7946-0000', '0207946O000']) {
    test(
      `rejects a telephone typed as "${telephone}"`,
      {
        tag: [
          '@regression',
          '@domain:owners',
          '@layer:L3',
          '@op:addOwner',
          '@technique:error-guessing',
          '@risk:owner-records',
        ],
      },
      async ({ api }) => {
        const res = await ownersApi(api).addOwner({
          body: { ...newOwner(), telephone },
          expectStatus: 400,
          schema: undefined,
        });
        expect(JSON.stringify(res.body)).toContain('telephone');
      },
    );
  }
});
