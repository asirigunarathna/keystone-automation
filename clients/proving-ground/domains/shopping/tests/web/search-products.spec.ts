import { expect, step, test } from '@framework';
import { ShoppingFlow } from '../../flows/shopping.flow';

test.describe('Search products', () => {
  test(
    'finds products matching the term',
    {
      tag: [
        '@smoke',
        '@domain:shopping',
        '@req:SHOP-1',
        '@tc:TC-SHOP-001',
        '@technique:equivalence-partitioning',
        '@risk:search-results',
      ],
    },
    async ({ openPage }) => {
      const shop = await step('Given a shopper on the home page', 'the shop is open and ready', () =>
        ShoppingFlow.open(openPage),
      );
      await step('When they search for "apple"', 'results for "apple" are shown', () =>
        shop.searchFor('apple'),
      );
      await step('Then apple products are listed', 'Apple Juice (1000ml) is listed', () =>
        expect(shop.product('Apple Juice (1000ml)')).toBeVisible(),
      );
    },
  );

  test(
    'excludes products that do not match',
    {
      tag: [
        '@regression',
        '@domain:shopping',
        '@req:SHOP-1',
        '@tc:TC-SHOP-002',
        '@technique:equivalence-partitioning',
        '@risk:search-results',
      ],
    },
    async ({ openPage }) => {
      const shop = await ShoppingFlow.open(openPage);
      await shop.searchFor('apple');
      await expect(shop.product('Apple Juice (1000ml)')).toBeVisible();
      await expect(shop.product('Banana Juice (1000ml)')).toHaveCount(0);
    },
  );
});
