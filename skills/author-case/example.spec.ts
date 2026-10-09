import { expect, step, test } from '@framework';
import { CheckoutFlow } from '../../flows/checkout.flow';
import { newCustomer } from '../../data/customer.factory';

test(
  'pays with a saved card',
  { tag: ['@smoke', '@domain:checkout', '@req:ORD-12', '@tc:TC-310'] },
  async ({ openPage, api, cleanup }) => {
    const customer = await CheckoutFlow.registerCustomer(api, newCustomer());
    cleanup.add(`customer ${customer.id}`, () => CheckoutFlow.removeCustomer(api, customer.id));

    const checkout = await step('Given a customer with a saved card', 'the customer is signed in', () =>
      CheckoutFlow.open(openPage, customer),
    );
    await step('When they pay with it', 'payment is accepted', () => checkout.payWithSavedCard());
    await step('Then the order is confirmed', 'status shows Confirmed', () =>
      expect(checkout.orderStatus).toHaveText('Confirmed'),
    );
  },
);
