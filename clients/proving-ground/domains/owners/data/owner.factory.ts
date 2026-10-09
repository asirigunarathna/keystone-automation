import { defineFactory, TEST_VALUES } from '@framework';
import type { Owner } from '../api/owners.generated';

export type NewOwner = Omit<Owner, 'id' | 'pets'>;

/** Fictional, run-unique owners (DAT-001, DAT-002). PetClinic accepts letters only in names. */
export const newOwner = defineFactory<NewOwner>(({ letters }) => ({
  firstName: 'Keystone',
  lastName: `Probe${letters}`,
  address: TEST_VALUES.street,
  city: TEST_VALUES.city,
  telephone: TEST_VALUES.phone,
}));
