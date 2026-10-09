import { expect, test as base } from '@playwright/test';
import { FrameworkError } from '../../../src/core';
import { defineFactory, TEST_VALUES, test as dataTest } from '../../../src/modules/data';

interface Customer {
  name: string;
  email: string;
  phone: string;
}
const newCustomer = defineFactory<Customer>(({ letters, email }) => ({
  name: `Test Customer ${letters}`,
  email: email('customer'),
  phone: TEST_VALUES.phone,
}));

base('factories build fresh, run-unique, synthetic data with overrides (#43)', () => {
  const a = newCustomer();
  const b = newCustomer({ phone: '0000000000' });
  expect(a.name).not.toBe(b.name);
  expect(a.email).toMatch(/^customer\.[a-z0-9]+@example\.com$/);
  expect(b.phone).toBe('0000000000');
  expect(a.name).toMatch(/^Test Customer [a-z]+$/);
});

base('a real-looking email fails at build time (DAT-001)', () => {
  expect(() => newCustomer({ email: 'someone@gmail.com' })).toThrow(FrameworkError); // pii-allow: negative test of the guard
  expect(() => newCustomer({ email: 'someone@shop.test' })).not.toThrow();
});

const test = dataTest;
const order: string[] = [];

test.describe.serial('cleanup', () => {
  test('runs undo steps in reverse order and reports failures as amber', async ({ cleanup }) => {
    cleanup.add('first', async () => void order.push('first'));
    cleanup.add('broken', async () => {
      throw new Error('server unavailable');
    });
    cleanup.add('last', async () => void order.push('last'));
    expect(order).toEqual([]); // nothing runs until the test ends
  });

  test('after the test: reverse order, failure did not stop the rest', () => {
    expect(order).toEqual(['last', 'first']);
  });
});
