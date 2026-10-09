import type { Owner } from '../api/owners.generated';

export type NewOwner = Omit<Owner, 'id' | 'pets'>;

let sequence = 0;

/** Letters only: the system accepts names made of letters (an encoded counter keeps them unique). */
const letters = (n: number): string => n.toString(26).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!);

/** Fictional, unique owners (DAT-001, DAT-002); every test creates its own and removes it. */
export function newOwner(overrides: Partial<NewOwner> = {}): NewOwner {
  sequence += 1;
  return {
    firstName: 'Keystone',
    lastName: `Probe${letters(Date.now() % 1_000_000)}${letters(sequence)}`,
    address: '1 Test Street',
    city: 'Testville',
    telephone: '0123456789',
    ...overrides,
  };
}
