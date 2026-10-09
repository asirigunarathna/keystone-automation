import { expect, test, z } from '@framework';
import { VetSchema } from '../../api/vet.schema';

test(
  'lists vets with their specialties',
  { tag: ['@regression', '@domain:vets', '@layer:L3', '@op:listVets'] },
  async ({ api }) => {
    const res = await api.get('vets', { schema: z.array(VetSchema), expectStatus: 200 });
    expect(res.body.some((vet) => vet.specialties.length > 0)).toBe(true);
  },
);
