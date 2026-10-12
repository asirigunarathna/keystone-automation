import { FrameworkError } from '@core';

/** Values approved by the test data policy (docs/test-data-policy.md, DAT-001). */
export const TEST_VALUES = Object.freeze({
  phone: '0123456789',
  street: '1 Test Street',
  city: 'Testville',
  postcode: 'TE5 7ST',
  emailDomain: 'example.com',
});

const RESERVED_EMAIL =
  /@([a-z0-9-]+\.)*(example\.(com|org|net)|[a-z0-9-]+\.(test|invalid|example)|localhost)$/i;
const EMAIL = /[A-Z0-9._%+-]{1,64}@[A-Z0-9-]{1,63}(?:\.[A-Z0-9-]{1,63}){0,8}\.[A-Z]{2,24}/gi;

/** Run-unique building blocks for one factory call. */
export interface Unique {
  /** Increments per call within this worker. */
  n: number;
  /** Unique across workers and runs: base36 run stamp, worker and counter, e.g. "lq3k2-1-7". */
  id: string;
  /** Letters only, for systems that reject digits in names. */
  letters: string;
  /** A reserved-domain address, e.g. unique.email('buyer') → "buyer.lq3k21g@example.com". */
  email(prefix?: string): string;
}

const RUN = Date.now().toString(36);
const WORKER = process.env.TEST_WORKER_INDEX ?? '0';
const toLetters = (s: string) => s.replace(/[^a-z0-9]/gi, '').replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!);

/**
 * Defines a typed factory (DAT-001, DAT-002): every call builds fresh, synthetic, run-unique data
 * and accepts overrides. Output is checked against the data policy, so a real-looking email fails
 * at build time rather than in a review.
 *
 *   export const newOwner = defineFactory<NewOwner>(({ letters }) => ({ firstName: 'Keystone', lastName: `Probe${letters}`, ... }));
 */
export function defineFactory<T extends object>(build: (unique: Unique) => T): (overrides?: Partial<T>) => T {
  let n = 0;
  return (overrides = {}) => {
    n += 1;
    const id = `${RUN}-${WORKER}-${n}`;
    const unique: Unique = {
      n,
      id,
      letters: toLetters(id),
      email: (prefix = 'user') => `${prefix}.${id.replace(/-/g, '')}@${TEST_VALUES.emailDomain}`,
    };
    const value = { ...build(unique), ...overrides };
    assertSynthetic(value);
    return value;
  };
}

/** Throws when a value carries an email outside the reserved domains (DAT-001). */
export function assertSynthetic(value: unknown): void {
  const text = JSON.stringify(value) ?? '';
  const real = (text.match(EMAIL) ?? []).filter((e) => !RESERVED_EMAIL.test(e));
  if (real.length)
    throw new FrameworkError(
      `Test data must use reserved email domains (DAT-001); found ${real.join(', ')}`,
      'DATA_NOT_SYNTHETIC',
    );
}
