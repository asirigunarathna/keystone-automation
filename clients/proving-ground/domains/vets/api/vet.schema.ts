import { z } from '@framework';

export const VetSchema = z.object({
  id: z.number().int().positive(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  specialties: z.array(z.object({ id: z.number().int(), name: z.string() })),
});
