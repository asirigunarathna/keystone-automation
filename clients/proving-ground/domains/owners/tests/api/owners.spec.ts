import { expect, test, z } from '@framework';
import { OwnerSchema } from '../../api/owner.schema';
import { newOwner } from '../../data/owner.factory';

test.describe('Owners API', () => {
  test(
    'lists owners that honour the contract',
    { tag: ['@smoke', '@domain:owners', '@layer:L3', '@op:listOwners'] },
    async ({ api }) => {
      const res = await api.get('owners', { schema: z.array(OwnerSchema), expectStatus: 200 });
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
      const draft = newOwner();
      const created = await api.post('owners', { body: draft, schema: OwnerSchema, expectStatus: 201 });
      try {
        const read = await api.get(`owners/${created.body.id}`, { schema: OwnerSchema, expectStatus: 200 });
        expect(read.body).toMatchObject(draft);
      } finally {
        await api.delete(`owners/${created.body.id}`, { expectStatus: 204 });
      }
      await api.get(`owners/${created.body.id}`, { expectStatus: 404 });
    },
  );

  test(
    'rejects an owner without required fields',
    { tag: ['@regression', '@domain:owners', '@layer:L3', '@op:addOwner'] },
    async ({ api }) => {
      const res = await api.post('owners', { body: { firstName: '', lastName: 'X' }, expectStatus: 400 });
      expect(JSON.stringify(res.body)).toContain('telephone');
    },
  );
});
