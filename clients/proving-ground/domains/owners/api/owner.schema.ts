import { z } from '@framework';

export const PetSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  birthDate: z.string(),
  ownerId: z.number().int().positive().nullable().optional(),
  type: z.object({ id: z.number().int(), name: z.string() }),
  visits: z.array(z.unknown()),
});

export const OwnerSchema = z.object({
  id: z.number().int().positive(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  address: z.string(),
  city: z.string(),
  telephone: z.string().regex(/^\d{1,10}$/),
  pets: z.array(PetSchema),
});
export type Owner = z.infer<typeof OwnerSchema>;
export type NewOwner = Omit<Owner, 'id' | 'pets'>;
